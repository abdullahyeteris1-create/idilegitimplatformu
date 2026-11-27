import type { NextRequest } from "next/server";
import { GameRoomError } from "@/lib/multiplayer/server";
import { isArenaUUID } from "@/lib/zihin-arenasi/platform";
import { arenaActor, arenaBody, arenaJson, arenaRequest } from "@/lib/zihin-arenasi/platform-http";
import { managePlatformRoom, readArenaRoom, setArenaReady, startPlatformMatch } from "@/lib/zihin-arenasi/platform-server";

type Context = { params: Promise<{ roomId: string }> };

export function GET(request: NextRequest, context: Context) {
  return arenaRequest(async () => {
    const actor = await arenaActor(request);
    const { roomId } = await context.params;
    const match = request.nextUrl.searchParams.get("match");
    if (match && (actor.role !== "teacher" || !isArenaUUID(match))) throw new GameRoomError(403, "Bu maç sonucu için yetkiniz yok.");
    return arenaJson(await readArenaRoom(actor, roomId, match));
  });
}

export function POST(request: NextRequest, context: Context) {
  return arenaRequest(async () => {
    const actor = await arenaActor(request, "action");
    const { roomId } = await context.params;
    const { action, ready, studentId } = await arenaBody(request);
    if (!isArenaUUID(roomId)) throw new GameRoomError(404, "Arena odası bulunamadı.");
    if (actor.role === "student") {
      if (action !== "ready" || typeof ready !== "boolean") throw new GameRoomError(403, "Bu işlem için yetkiniz yok.");
      await setArenaReady(actor, roomId, ready);
    } else if (action === "start") {
      await startPlatformMatch(actor, roomId);
    } else if (action === "close" || action === "kick" && isArenaUUID(studentId)) {
      await managePlatformRoom(actor, roomId, action, action === "kick" && isArenaUUID(studentId) ? studentId : null);
    } else throw new GameRoomError(400, "Arena oda işlemi geçersiz.");
    return arenaJson({ ok: true });
  });
}
