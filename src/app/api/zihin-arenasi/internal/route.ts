import type { NextRequest } from "next/server";
import { GameRoomError } from "@/lib/multiplayer/server";
import { isArenaUUID, isBaseSlot, type ArenaTicketClaims } from "@/lib/zihin-arenasi/platform";
import { arenaBody, arenaJson, arenaRequest, requireArenaEnabled } from "@/lib/zihin-arenasi/platform-http";
import { authorizePlatformMatch, finalizePlatformMatch, parseMatchScores } from "@/lib/zihin-arenasi/platform-server";
import { arenaSecrets, authService } from "@/lib/zihin-arenasi/tickets";
import { canAccessArenaStudent, canAccessArenaTeacher } from "@/lib/zihin-arenasi/access";

function parseClaims(value: unknown): ArenaTicketClaims | undefined {
  if (!value || typeof value !== "object") return;
  const claims = value as ArenaTicketClaims;
  if (!isArenaUUID(claims.match)) return;
  if (claims.role === "player" && isBaseSlot(claims.slot) && isArenaUUID(claims.subject)) return claims;
  if (claims.role === "spectator" && claims.slot === null && typeof claims.subject === "string" && /^[a-f\d]{64}$/.test(claims.subject)) return claims;
}

export function POST(request: NextRequest) {
  return arenaRequest(async () => {
    const secrets = arenaSecrets();
    if (!secrets || !authService(request.headers.get("authorization"), secrets.service)) {
      throw new GameRoomError(401, "Arena servis yetkisi yok.");
    }
    const body = await arenaBody(request);
    if (body.type === "authorize") {
      requireArenaEnabled();
      const claims = parseClaims(body.claims);
      if (!claims) throw new GameRoomError(400, "Arena bağlantı bilgisi geçersiz.");
      const allowed = claims.role === "player" ? canAccessArenaStudent(claims.subject) : canAccessArenaTeacher();
      if (!allowed) throw new GameRoomError(403, "Arena bağlantı izni yok.");
      await authorizePlatformMatch(claims);
      return arenaJson({ ok: true });
    }
    // A paused Arena still accepts authenticated results from games already completed.
    if (body.type === "finalize" && isArenaUUID(body.match) && (body.outcome === "completed" || body.outcome === "cancelled")) {
      const scores = parseMatchScores(body.scores);
      if (!scores) throw new GameRoomError(400, "Arena maç sonucu geçersiz.");
      return arenaJson({ status: await finalizePlatformMatch(body.match, body.outcome, scores) });
    }
    throw new GameRoomError(400, "Arena servis işlemi geçersiz.");
  }, "callback");
}
