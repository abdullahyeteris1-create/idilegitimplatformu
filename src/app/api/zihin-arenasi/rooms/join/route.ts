import type { NextRequest } from "next/server";
import { GameRoomError } from "@/lib/multiplayer/server";
import { arenaActor, arenaBody, arenaJson, arenaRequest } from "@/lib/zihin-arenasi/platform-http";
import { joinArenaRoom } from "@/lib/zihin-arenasi/platform-server";

export function POST(request: NextRequest) {
  return arenaRequest(async () => {
    const actor = await arenaActor(request, "join");
    if (actor.role !== "student") throw new GameRoomError(403, "Katılmak için öğrenci oturumu gerekir.");
    const { code } = await arenaBody(request);
    if (typeof code !== "string" || !/^[1-9]\d{5}$/.test(code)) throw new GameRoomError(400, "Altı haneli oda kodunu girin.");
    return arenaJson({ roomId: await joinArenaRoom(actor, code) });
  });
}
