import "server-only";

import { randomInt } from "node:crypto";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { GameRoomError, type GameRoomActor } from "@/lib/multiplayer/server";
import { MATCH_DURATIONS } from "./network";
import { type ArenaSettings } from "./modes";
import { isArenaUUID, isBaseSlot, matchRoomId, type ArenaTicketClaims, type MatchScore, type PlatformMatch, type PlatformRoomSummary, type PlatformRoomView, type PlatformSeat, type SavedMatch } from "./platform";
import { arenaSecrets, issueArenaTicket } from "./tickets";

type RoomRow = {
  id: string; code: string; status: PlatformRoomView["status"]; owner_hash: string;
  mode: ArenaSettings["mode"]; difficulty: ArenaSettings["difficulty"]; capacity: number; seconds: number; expires_at: string;
};
type MemberRow = { student_id: string; display_name: string; slot: PlatformSeat["slot"]; ready: boolean };
type MatchRow = {
  id: string; room_id: string; mode: ArenaSettings["mode"]; difficulty: ArenaSettings["difficulty"]; seconds: number;
  roster: PlatformSeat[]; status: SavedMatch["status"]; provisioned_at: string | null; created_at: string; finished_at: string | null;
};
type Teacher = Extract<GameRoomActor, { role: "teacher" }>;
type Student = Extract<GameRoomActor, { role: "student" }>;

const ROOM_COLUMNS = "id,code,status,owner_hash,mode,difficulty,capacity,seconds,expires_at";
const MATCH_COLUMNS = "id,room_id,mode,difficulty,seconds,roster,status,provisioned_at,created_at,finished_at";

function db() {
  const client = getSupabaseServiceRoleClient();
  if (!client) throw new GameRoomError(503, "Arena veritabanı yapılandırılmadı.");
  return client;
}

function fail(error: { message?: string } | null): never {
  const errors: Record<string, [number, string]> = {
    arena_not_found: [404, "Arena odası bulunamadı."],
    arena_forbidden: [403, "Bu Arena odası için yetkiniz yok."],
    arena_full: [409, "Arena odası dolu."],
    arena_not_waiting: [409, "Oda bu işleme açık değil."],
    arena_not_ready: [409, "Başlamak için en az iki öğrenci ve tüm öğrencilerin hazır olması gerekir."],
    arena_invalid_result: [400, "Maç sonucu doğrulanamadı."],
  };
  const status = errors[error?.message ?? ""] ?? [503, "Arena veritabanı işlemi tamamlanamadı."];
  throw new GameRoomError(status[0], status[1]);
}

async function rpc<T>(name: string, parameters: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(name, parameters);
  if (error) fail(error);
  return data as T;
}

function settingsOf(row: Pick<RoomRow, "mode" | "difficulty">): ArenaSettings {
  return { mode: row.mode, difficulty: row.difficulty };
}

function matchView(row: MatchRow): SavedMatch {
  return { id: row.id, status: row.status, createdAt: row.created_at, finishedAt: row.finished_at };
}

async function roomRow(id: string, allowExpired = false): Promise<RoomRow> {
  if (!isArenaUUID(id)) throw new GameRoomError(404, "Arena odası bulunamadı.");
  const { data, error } = await db().from("arena_rooms").select(ROOM_COLUMNS).eq("id", id).maybeSingle();
  if (error) fail(error);
  if (!data || (!allowExpired && new Date((data as RoomRow).expires_at).getTime() <= Date.now())) {
    throw new GameRoomError(404, "Arena odası bulunamadı veya süresi doldu.");
  }
  return data as RoomRow;
}

async function membership(room: string, studentId: string): Promise<MemberRow> {
  const { data, error } = await db().from("arena_room_members").select("student_id,display_name,slot,ready")
    .eq("room_id", room).eq("student_id", studentId).is("kicked_at", null).maybeSingle();
  if (error) fail(error);
  if (!data) throw new GameRoomError(403, "Bu Arena odasında aktif üyeliğiniz yok.");
  return data as MemberRow;
}

export async function listArenaRooms(actor: Teacher): Promise<PlatformRoomSummary[]> {
  const { data, error } = await db().from("arena_rooms").select("id,code,status,mode,difficulty")
    .eq("owner_hash", actor.ownerHash).order("created_at", { ascending: false }).limit(20);
  if (error) fail(error);
  return (data ?? []).map((row) => ({ id: row.id, code: row.code, status: row.status, settings: settingsOf(row) }));
}

export async function createArenaRoom(actor: Teacher, settings: ArenaSettings, capacity: number, seconds: number) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const { data, error } = await db().from("arena_rooms").insert({
      code: String(randomInt(100000, 1000000)), owner_hash: actor.ownerHash, ...settings, capacity, seconds,
    }).select("id").single();
    if (data) return data.id as string;
    if (error?.code !== "23505") fail(error);
  }
  throw new GameRoomError(503, "Benzersiz oda kodu üretilemedi.");
}

export function joinArenaRoom(actor: Student, code: string) {
  return rpc<string>("arena_join_v1", { p_code: code, p_student: actor.studentId, p_name: actor.displayName });
}

export function setArenaReady(actor: Student, id: string, ready: boolean) {
  return rpc<void>("arena_ready_v1", { p_room: id, p_student: actor.studentId, p_ready: ready });
}

async function readMatch(id: string): Promise<MatchRow> {
  const { data, error } = await db().from("arena_matches").select(MATCH_COLUMNS).eq("id", id).maybeSingle();
  if (error) fail(error);
  if (!data) throw new GameRoomError(404, "Arena maçı bulunamadı.");
  return data as MatchRow;
}

export async function readArenaRoom(actor: GameRoomActor, id: string, requestedMatch: string | null): Promise<PlatformRoomView> {
  const room = await roomRow(id, actor.role === "teacher");
  let slot: PlatformRoomView["slot"] = null;
  if (actor.role === "teacher") {
    if (room.owner_hash !== actor.ownerHash) throw new GameRoomError(403, "Bu Arena odası size ait değil.");
  } else slot = (await membership(id, actor.studentId)).slot;
  const [members, matches] = await Promise.all([
    db().from("arena_room_members").select("student_id,display_name,slot,ready").eq("room_id", id).is("kicked_at", null).order("slot"),
    db().from("arena_matches").select(MATCH_COLUMNS).eq("room_id", id).order("created_at", { ascending: false }).limit(actor.role === "teacher" ? 20 : 1),
  ]);
  if (members.error) fail(members.error);
  if (matches.error) fail(matches.error);
  const history = (matches.data ?? []) as MatchRow[];
  const current = history[0];
  const selected = requestedMatch && actor.role === "teacher" ? history.find((row) => row.id === requestedMatch) : current;
  if (requestedMatch && !selected) throw new GameRoomError(404, "Bu odaya ait sonuç bulunamadı.");
  let results: PlatformRoomView["results"] = [];
  if (selected?.status === "completed") {
    const query = db().from("arena_match_results")
      .select("display_name,slot,score,correct,wrong,accuracy,completed_tasks,longest_task,rank")
      .eq("match_id", selected.id).order("rank").order("slot");
    const response = await query;
    if (response.error) fail(response.error);
    results = (response.data ?? []).map((row) => ({
      name: row.display_name, slot: row.slot, score: row.score, correct: row.correct, wrong: row.wrong,
      // Match members see the live-board fields; detailed learning statistics remain teacher-only.
      accuracy: actor.role === "teacher" ? row.accuracy : 0,
      completedTasks: actor.role === "teacher" ? row.completed_tasks : 0,
      longestTask: actor.role === "teacher" ? row.longest_task : 0,
      rank: row.rank,
    }));
  }
  return {
    id, code: room.code, status: room.status, settings: settingsOf(room), capacity: room.capacity, seconds: room.seconds, slot,
    members: ((members.data ?? []) as MemberRow[]).map((member) => ({
      name: member.display_name, slot: member.slot, ready: member.ready,
      ...(actor.role === "teacher" ? { studentId: member.student_id } : {}),
    })),
    match: current ? matchView(current) : null,
    provisioned: Boolean(current?.provisioned_at), history: history.map(matchView), results,
  };
}

function arenaGameUrl(variable: "ARENA_GAME_INTERNAL_URL" | "ARENA_GAME_PUBLIC_URL") {
  try {
    const url = new URL(process.env[variable] ?? "");
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/"
      || !(url.protocol === "https:" || url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) throw new Error();
    return url.origin;
  } catch {
    throw new GameRoomError(503, "Arena oyun servisi adresi yapılandırılmadı.");
  }
}

async function control(body: object) {
  const secrets = arenaSecrets();
  if (!secrets) throw new GameRoomError(503, "Arena servis anahtarları yapılandırılmadı.");
  try {
    const response = await fetch(`${arenaGameUrl("ARENA_GAME_INTERNAL_URL")}/arena-control`, {
      method: "POST", headers: { authorization: `Bearer ${secrets.service}`, "content-type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(6000), cache: "no-store", redirect: "error",
    });
    if (response.ok) return;
  } catch {}
  throw new GameRoomError(503, "Arena oyun servisine ulaşılamadı. İşlemi yeniden deneyin.");
}

export async function startPlatformMatch(actor: Teacher, id: string) {
  const room = await roomRow(id);
  if (room.owner_hash !== actor.ownerHash) throw new GameRoomError(403, "Bu Arena odası size ait değil.");
  // Validate configuration and readiness before reserving the SQL match.
  arenaGameUrl("ARENA_GAME_INTERNAL_URL");
  arenaGameUrl("ARENA_GAME_PUBLIC_URL");
  if (!arenaSecrets()) throw new GameRoomError(503, "Arena servis anahtarları yapılandırılmadı.");
  await control({ type: "probe" });
  const matchId = await rpc<string>("arena_start_v1", { p_room: id, p_owner: actor.ownerHash });
  const match = await readMatch(matchId);
  if (!match.provisioned_at && match.status === "active") {
    const descriptor: PlatformMatch = {
      id: match.id, roomId: id, owner: actor.ownerHash, seconds: match.seconds,
      settings: settingsOf(match), roster: match.roster,
    };
    await control({ type: "open", match: descriptor });
    const { error } = await db().from("arena_matches").update({ provisioned_at: new Date().toISOString() })
      .eq("id", match.id).eq("status", "active").is("provisioned_at", null);
    if (error) fail(error);
  }
  return match.id;
}

export async function managePlatformRoom(actor: Teacher, id: string, action: "kick" | "close", studentId: string | null) {
  let appliedToMatch: string | undefined;
  if (action === "kick" && studentId) {
    const room = await roomRow(id, true);
    if (room.owner_hash !== actor.ownerHash) throw new GameRoomError(403, "Bu Arena odası size ait değil.");
    if (room.status === "playing") {
      const { data, error } = await db().from("arena_matches").select("id,roster").eq("room_id", id).eq("status", "active").maybeSingle();
      if (error) fail(error);
      const seat = (data?.roster as PlatformSeat[] | undefined)?.find((entry) => entry.studentId === studentId);
      if (seat && data?.id) {
        // Revoke live input before persisting a successful removal.
        await control({ type: "kick", matchId: data.id, slot: seat.slot });
        appliedToMatch = data.id;
      }
    }
  }
  const result = await rpc<{ matchId: string | null; slot: number | null }>("arena_manage_v1", {
    p_room: id, p_owner: actor.ownerHash, p_action: action, p_student: studentId,
  });
  if (result.matchId && result.matchId !== appliedToMatch) await control({ type: action, matchId: result.matchId, slot: result.slot });
}

export async function authorizePlatformMatch(claims: ArenaTicketClaims) {
  const match = await readMatch(claims.match);
  if (match.status !== "active" || !match.provisioned_at) throw new GameRoomError(409, "Arena maçı bağlantıya açık değil.");
  const room = await roomRow(match.room_id);
  if (room.status !== "playing") throw new GameRoomError(409, "Arena maçı bağlantıya açık değil.");
  if (claims.role === "spectator") {
    if (claims.subject !== room.owner_hash) throw new GameRoomError(403, "Bu maçı izleme yetkiniz yok.");
  } else {
    const member = await membership(room.id, claims.subject);
    if (member.slot !== claims.slot || !match.roster.some((seat) => seat.studentId === claims.subject && seat.slot === claims.slot)) {
      throw new GameRoomError(403, "Bu maçta oyuncu koltuğunuz yok.");
    }
  }
}

export async function createPlatformTicket(actor: GameRoomActor, roomId: string) {
  const room = await roomRow(roomId);
  if (actor.role === "teacher" && room.owner_hash !== actor.ownerHash) throw new GameRoomError(403, "Bu maçı izleme yetkiniz yok.");
  const member = actor.role === "student" ? await membership(roomId, actor.studentId) : null;
  const { data, error } = await db().from("arena_matches").select("id").eq("room_id", roomId).eq("status", "active").maybeSingle();
  if (error) fail(error);
  if (!data) throw new GameRoomError(409, "Arena maçı henüz bağlantıya açık değil.");
  const claims: ArenaTicketClaims = actor.role === "student" && member
    ? { match: data.id, subject: actor.studentId, role: "player", slot: member.slot }
    : { match: data.id, subject: room.owner_hash, role: "spectator", slot: null };
  await authorizePlatformMatch(claims);
  const secrets = arenaSecrets();
  if (!secrets) throw new GameRoomError(503, "Arena servis anahtarları yapılandırılmadı.");
  return { match: data.id, roomId: matchRoomId(data.id), endpoint: arenaGameUrl("ARENA_GAME_PUBLIC_URL"), ticket: issueArenaTicket(claims, secrets.ticket) };
}

export function finalizePlatformMatch(match: string, outcome: "completed" | "cancelled", scores: MatchScore[]) {
  return rpc<SavedMatch["status"]>("arena_finalize_v1", { p_match: match, p_outcome: outcome, p_scores: scores });
}

export function parseRoomDuration(value: unknown): value is number {
  return MATCH_DURATIONS.some((seconds) => seconds === value);
}

export function parseMatchScores(value: unknown): MatchScore[] | undefined {
  if (!Array.isArray(value) || value.length > 6) return;
  const list: MatchScore[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || !isBaseSlot(item.slot)) return;
    const score = item as MatchScore;
    if (![score.score, score.correct, score.wrong, score.completedTasks, score.longestTask].every((number) => Number.isSafeInteger(number) && number >= 0)) return;
    list.push({ slot: score.slot, score: score.score, correct: score.correct, wrong: score.wrong, completedTasks: score.completedTasks, longestTask: score.longestTask });
  }
  return list;
}
