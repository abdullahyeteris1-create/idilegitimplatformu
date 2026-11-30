import { randomBytes } from "node:crypto";
import { Room, ServerError, matchMaker, type Client } from "@colyseus/core";
import { createNetworkArena, disconnectArenaPlayer, startArena, stepArena, type ArenaEvent, type ArenaInputs, type ArenaState } from "../../src/lib/zihin-arenasi/simulation";
import { makeMatchFrame, parseMovement, SERVER_TICK_MS, SNAPSHOT_MS, type MatchSnapshot, type MovementPacket } from "../../src/lib/zihin-arenasi/network";
import { ArenaTicketGate, arenaSecrets } from "../../src/lib/zihin-arenasi/tickets";
import { PLATFORM_ROOM_TYPE, isArenaUUID, matchRoomId, type ArenaTicketClaims, type MatchScore, type PlatformMatch } from "../../src/lib/zihin-arenasi/platform";
import { recordArenaTick } from "./arena-telemetry";
import { DeliveryError, ResultsOutbox, type Result } from "./results-outbox";
import type { BaseSlot } from "../../src/lib/zihin-arenasi/neon-city";

type Connection = { claims: ArenaTicketClaims; packet?: MovementPacket; pickupRequested?: boolean; ack: number; lastInput: number };
const rooms = new Map<string, PlatformArenaRoom>();
const pending = new Map<string, { permit: string; started: Promise<unknown> }>();
const gate = new ArenaTicketGate();
const START_WINDOW_MS = 45_000;

export const PLATFORM_IDLE_MS = 60_000;
let outbox: ResultsOutbox | undefined;
let accepting = true;
const retired = new Map<string, number>();

async function callback(body: object) {
  const secrets = arenaSecrets();
  const url = process.env.ARENA_APP_URL;
  if (!secrets || !url) throw new DeliveryError("callback_unconfigured", true);
  try {
    return await fetch(new URL("/api/zihin-arenasi/internal", url), {
      method: "POST", headers: { authorization: `Bearer ${secrets.service}`, "content-type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(5000), redirect: "error",
    });
  } catch { throw new DeliveryError("callback_unreachable", true); }
}

async function authorize(claims: ArenaTicketClaims) {
  try { return (await callback({ type: "authorize", claims })).ok; }
  catch { return false; }
}

export function initializePlatform(directory: string) {
  outbox = new ResultsOutbox(directory, async (result) => {
    const response = await callback({ type: "finalize", ...result });
    if (!response.ok) {
      await response.body?.cancel();
      throw new DeliveryError(`callback_http_${response.status}`, response.status >= 500 || response.status === 429);
    }
    const { status } = await response.json();
    if (status !== "completed" && status !== "cancelled") throw new DeliveryError("callback_invalid_ack", true);
    if (status !== result.outcome) console.warn(JSON.stringify({
      event: "arena_result_existing_outcome", match: result.match, requested: result.outcome, status,
    }));
  });
  outbox.start();
  return outbox;
}

export function platformReady() { return accepting && (outbox?.writable ?? false); }

export async function drainPlatform(grace: number) {
  accepting = false;
  await Promise.allSettled([...pending.values()].map(({ started }) => started));
  const deadline = Date.now() + grace;
  while (Date.now() < deadline && [...rooms.values()].some((room) => room.playing)) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  for (const room of rooms.values()) room.stopForShutdown();
  outbox?.stop();
  await outbox?.flush();
}

export async function openPlatformRoom(match: PlatformMatch) {
  if (!platformReady() || !outbox) throw new Error("Arena not ready");
  const other = pending.get(match.id);
  if (other) { await other.started; return; }
  if (rooms.has(match.id)) return;
  const previous = retired.get(match.id);
  if (outbox.has(match.id) || previous && previous > Date.now()) throw new Error("Arena match already ended");
  for (const [id, until] of retired) if (until <= Date.now()) retired.delete(id);
  outbox.begin(match.id);
  const permit = randomBytes(32).toString("hex");
  const started = Promise.resolve().then(() => matchMaker.createRoom(PLATFORM_ROOM_TYPE, { match, permit }));
  pending.set(match.id, { permit, started });
  try { await started; }
  catch (error) {
    outbox.finish({ match: match.id, outcome: "cancelled", scores: [] });
    throw error;
  } finally { pending.delete(match.id); }
}

export async function controlPlatformRoom(match: string, type: "kick" | "close", slot?: BaseSlot) {
  await pending.get(match)?.started;
  const room = rooms.get(match);
  if (room && type === "kick" && slot !== undefined) room.kick(slot);
  if (room && type === "close") {
    room.stopForShutdown();
  }
}

export class PlatformArenaRoom extends Room {
  autoDispose = false;
  maxMessagesPerSecond = 35;
  private descriptor!: PlatformMatch;
  private game!: ArenaState;
  private connections = new Map<string, Connection>();
  private removedSlots = new Set<BaseSlot>();
  private events: ArenaEvent[] = [];
  private revision = 0;
  private accumulator = 0;
  private ticks = 0;
  private terminal?: Result;
  private terminalSaved = false;
  private nextDiskAttempt = 0;
  private diskFailures = 0;
  private idleSince?: number;

  get playing() { return !this.terminal && ["countdown", "playing"].includes(this.game.phase); }

  stopForShutdown() {
    if (!this.terminal) this.finish("cancelled");
    else if (!this.terminalSaved) this.stageResult();
    if (!this.terminalSaved) console.error(JSON.stringify({ event: "arena_result_not_fsynced_on_stop", match: this.descriptor.id }));
  }

  static async onAuth(token: string, options: { match?: unknown } | undefined) {
    const secrets = arenaSecrets();
    if (!secrets || !isArenaUUID(options?.match)) throw new ServerError(403, "Arena bağlantı izni yok.");
    const claims = gate.consume(token, options.match, secrets.ticket);
    const room = rooms.get(options.match);
    if (!claims || !room?.allows(claims) || !await authorize(claims)) {
      throw new ServerError(403, "Arena bağlantı izni yok.");
    }
    return claims;
  }

  onCreate({ match, permit }: { match?: PlatformMatch; permit?: string }) {
    if (!match || !permit || permit !== pending.get(match.id)?.permit || rooms.has(match.id)) {
      throw new ServerError(4210, "Arena maçı başlatma yetkisi yok.");
    }
    this.descriptor = match;
    this.roomId = matchRoomId(match.id);
    this.maxClients = match.roster.length + 1;
    this.game = createNetworkArena(match.roster.map(({ slot }) => slot), match.seconds * 1000, Math.random, match.settings);
    this.game.players.forEach((player) => { player.online = false; });
    rooms.set(match.id, this);
    this.onMessage("sync", (client) => this.sendFrame(client, []));
    this.onMessage("ping", (client, stamp: unknown) => {
      if (typeof stamp === "number" && Number.isFinite(stamp)) client.send("pong", stamp);
    });
    this.onMessage("move", (client, value: unknown) => {
      const connection = this.connections.get(client.sessionId);
      if (connection?.claims.role !== "player" || this.game.phase !== "playing" || this.terminal) return;
      const packet = parseMovement(value, connection.packet?.seq ?? connection.ack);
      if (!packet) return;
      connection.packet = packet;
      connection.pickupRequested ||= packet.pickup === true;
      connection.lastInput = performance.now();
    });
    this.clock.setTimeout(() => {
      if (this.game.phase !== "ready" || this.terminal) return;
      if (accepting && this.game.players.filter((player) => player.online).length >= 2) startArena(this.game);
      else this.finish("cancelled");
    }, START_WINDOW_MS);
    this.setSimulationInterval((ms) => this.tick(ms), SERVER_TICK_MS);
  }

  private allows(claims: ArenaTicketClaims) {
    if (this.terminal || claims.match !== this.descriptor.id) return false;
    if (claims.role === "spectator") {
      return claims.subject === this.descriptor.owner && ![...this.connections.values()].some((entry) => entry.claims.role === "spectator");
    }
    return !this.removedSlots.has(claims.slot)
      && this.descriptor.roster.some((entry) => entry.studentId === claims.subject && entry.slot === claims.slot)
      && ![...this.connections.values()].some((entry) => entry.claims.slot === claims.slot);
  }

  onJoin(client: Client) {
    const claims = client.auth as ArenaTicketClaims | undefined;
    if (!claims || !this.allows(claims)) throw new ServerError(4210, "Arena bağlantı izni yok.");
    this.connections.set(client.sessionId, { claims, ack: 0, lastInput: 0 });
    if (claims.role === "player") {
      const player = this.game.players.find((entry) => entry.slot === claims.slot)!;
      player.online = true;
      this.idleSince = undefined;
      if (accepting && this.game.phase === "ready") {
        const remaining = this.game.players.filter((entry) => !this.removedSlots.has(entry.slot));
        if (remaining.length >= 2 && remaining.every((entry) => entry.online)) startArena(this.game);
      }
    }
    this.publish();
  }

  // Platform sessions re-enter with a new ticket instead of using a raw Colyseus reconnection token.
  onDrop(client: Client) { this.release(client); }
  onLeave(client: Client) { this.release(client); }
  onDispose() {
    if (!this.descriptor) return;
    rooms.delete(this.descriptor.id);
    retired.set(this.descriptor.id, Date.now() + START_WINDOW_MS);
    const now = Date.now();
    for (const [id, until] of retired) if (until <= now) retired.delete(id);
  }

  kick(slot: BaseSlot) {
    this.removedSlots.add(slot);
    const client = this.clients.find((entry) => this.connections.get(entry.sessionId)?.claims.slot === slot);
    if (client) { this.release(client); client.leave(); }
  }

  private release(client: Client) {
    const entry = this.connections.get(client.sessionId);
    if (!entry) return;
    this.connections.delete(client.sessionId);
    if (entry.claims.role === "player") {
      disconnectArenaPlayer(this.game, entry.claims.slot, this.events);
      if (!this.game.players.some((player) => player.online)) this.idleSince = performance.now();
      this.publish();
    }
  }

  private tick(ms: number) {
    if (this.terminal) {
      if (!this.terminalSaved && performance.now() >= this.nextDiskAttempt) this.stageResult();
      return;
    }
    if (this.game.phase === "ready") return;
    if (this.idleSince !== undefined && performance.now() - this.idleSince >= PLATFORM_IDLE_MS) {
      this.finish("cancelled");
      return;
    }
    const tickStart = performance.now();
    try { this.simulate(ms); }
    finally { recordArenaTick(tickStart); }
  }

  private simulate(ms: number) {
    this.accumulator += Math.min(ms, 250);
    while (this.accumulator >= SERVER_TICK_MS) {
      this.accumulator -= SERVER_TICK_MS;
      const now = performance.now();
      const inputs: ArenaInputs = Object.fromEntries([...this.connections.values()]
        .filter((entry) => entry.claims.role === "player" && entry.packet && now - entry.lastInput < 250)
        .map((entry) => {
          entry.ack = entry.packet!.seq;
          const pickup = entry.pickupRequested;
          entry.pickupRequested = false;
          return [entry.claims.slot, { ...entry.packet!, pickup }];
        }));
      stepArena(this.game, inputs, this.events, SERVER_TICK_MS);
      this.ticks++;
      if (this.game.phase === "finished") { this.finish("completed"); return; }
      if (this.ticks % (SNAPSHOT_MS / SERVER_TICK_MS) === 0) this.publish();
    }
  }

  private publish() {
    this.revision++;
    for (const client of this.clients) this.sendFrame(client, this.events);
    this.events.length = 0;
  }

  private sendFrame(client: Client, events: ArenaEvent[]) {
    const entry = this.connections.get(client.sessionId);
    if (!entry || this.terminal && !this.terminalSaved) return;
    const frame: MatchSnapshot = {
      ...makeMatchFrame(this.game, entry.claims.slot), match: 1, revision: this.revision, ack: entry.ack, events,
      names: Object.fromEntries(this.descriptor.roster.map(({ slot, name }) => [slot, name])),
    };
    client.send("match", frame);
  }

  private finish(outcome: "completed" | "cancelled") {
    const scores: MatchScore[] = outcome === "completed" ? this.game.players.map((player) => ({
      slot: player.slot, score: player.score, correct: player.correct, wrong: player.wrong,
      completedTasks: player.completedTasks ?? 0, longestTask: player.longestTask ?? 0,
    })) : [];
    this.terminal = { match: this.descriptor.id, outcome, scores };
    this.stageResult();
  }

  private stageResult() {
    if (!this.terminal || this.terminalSaved || !outbox) return;
    try { outbox.finish(this.terminal); }
    catch {
      this.diskFailures++;
      this.nextDiskAttempt = performance.now() + Math.min(1000 * 2 ** Math.min(this.diskFailures - 1, 5), 30_000);
      if (this.diskFailures <= 3 || this.diskFailures % 10 === 0) {
        console.error(JSON.stringify({ event: "arena_result_disk_retry", match: this.terminal.match, attempt: this.diskFailures }));
      }
      return;
    }
    this.terminalSaved = true;
    if (this.terminal.outcome === "completed") this.publish();
    this.clock.setTimeout(() => { void this.disconnect(); }, this.terminal.outcome === "completed" ? 30_000 : 0);
  }
}
