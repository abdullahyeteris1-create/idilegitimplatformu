import type { NextRequest } from "next/server";
import { isAdminSessionValid } from "@/lib/auth/adminSession";
import { GameRoomError } from "@/lib/multiplayer/server";
import { canAccessArenaTeacher } from "@/lib/zihin-arenasi/access";
import { arenaJson, arenaRequest } from "@/lib/zihin-arenasi/platform-http";

export function GET(request: NextRequest) {
  return arenaRequest(async () => {
    if (!isAdminSessionValid(request) || !canAccessArenaTeacher()) {
      throw new GameRoomError(404, "Arena erişimi açık değil.");
    }
    return arenaJson({ enabled: true });
  });
}
