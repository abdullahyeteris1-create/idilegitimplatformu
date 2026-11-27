import type { NextRequest } from "next/server";
import { GameRoomError } from "@/lib/multiplayer/server";
import { validArenaSettings } from "@/lib/zihin-arenasi/modes";
import { arenaActor, arenaBody, arenaJson, arenaRequest } from "@/lib/zihin-arenasi/platform-http";
import { createArenaRoom, listArenaRooms, parseRoomDuration } from "@/lib/zihin-arenasi/platform-server";

async function teacher(request: NextRequest, create = false) {
  const actor = await arenaActor(request, create ? "create" : undefined);
  if (actor.role !== "teacher") throw new GameRoomError(403, "Bu işlem öğretmen oturumu gerektirir.");
  return actor;
}

export function GET(request: NextRequest) {
  return arenaRequest(async () => arenaJson({ rooms: await listArenaRooms(await teacher(request)) }));
}

export function POST(request: NextRequest) {
  return arenaRequest(async () => {
    const actor = await teacher(request, true);
    const { mode, difficulty, capacity, seconds } = await arenaBody(request);
    const settings = validArenaSettings(mode, difficulty);
    if (!settings || typeof capacity !== "number" || !Number.isInteger(capacity) || capacity < 2 || capacity > 6 || !parseRoomDuration(seconds)) {
      throw new GameRoomError(400, "Arena oda ayarları geçersiz.");
    }
    return arenaJson({ roomId: await createArenaRoom(actor, settings, capacity, seconds) }, 201);
  });
}
