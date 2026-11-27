import type { IncomingMessage, ServerResponse } from "node:http";
import { validArenaSettings } from "../../src/lib/zihin-arenasi/modes";
import { MATCH_DURATIONS } from "../../src/lib/zihin-arenasi/network";
import { isArenaUUID, isBaseSlot, type PlatformMatch } from "../../src/lib/zihin-arenasi/platform";
import { arenaSecrets, authService } from "../../src/lib/zihin-arenasi/tickets";
import { controlPlatformRoom, openPlatformRoom, platformReady } from "./PlatformArenaRoom";

function parseMatch(value: unknown): PlatformMatch | undefined {
  if (!value || typeof value !== "object") return;
  const candidate = value as PlatformMatch;
  if (!isArenaUUID(candidate.id) || !isArenaUUID(candidate.roomId) || typeof candidate.owner !== "string" || !/^[a-f\d]{64}$/.test(candidate.owner)
    || !MATCH_DURATIONS.some((duration) => duration === candidate.seconds)
    || !validArenaSettings(candidate.settings?.mode, candidate.settings?.difficulty)
    || !Array.isArray(candidate.roster) || candidate.roster.length < 2 || candidate.roster.length > 6
    || !candidate.roster.every((seat) => seat && isArenaUUID(seat.studentId) && isBaseSlot(seat.slot)
      && typeof seat.name === "string" && seat.name.length > 0 && seat.name.length <= 80)
    || new Set(candidate.roster.map((seat) => seat.studentId)).size !== candidate.roster.length
    || new Set(candidate.roster.map((seat) => seat.slot)).size !== candidate.roster.length) return;
  return candidate;
}

export async function platformControl(request: IncomingMessage, response: ServerResponse) {
  const secrets = arenaSecrets();
  if (!secrets || !authService(request.headers.authorization, secrets.service)) {
    response.writeHead(401).end();
    return;
  }
  let body;
  try {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request) {
      const buffer = Buffer.from(chunk);
      size += buffer.length;
      if (size > 8192) { response.writeHead(413).end(); return; }
      chunks.push(buffer);
    }
    body = JSON.parse(Buffer.concat(chunks).toString()) as Record<string, unknown>;
  } catch { response.writeHead(400).end(); return; }
  if (!body || typeof body !== "object") { response.writeHead(400).end(); return; }
  try {
    if (body.type === "probe") {
      if (!platformReady()) { response.writeHead(503).end(); return; }
    } else if (body.type === "open") {
      const match = parseMatch(body.match);
      if (!match) { response.writeHead(400).end(); return; }
      await openPlatformRoom(match);
    } else if ((body.type === "close" || body.type === "kick") && isArenaUUID(body.matchId)
      && (body.type === "close" || isBaseSlot(body.slot))) {
      await controlPlatformRoom(body.matchId, body.type, isBaseSlot(body.slot) ? body.slot : undefined);
    } else { response.writeHead(400).end(); return; }
    response.writeHead(204).end();
  } catch { response.writeHead(503).end(); }
}
