import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { isSameOriginRequest } from "@/lib/auth/sameOriginRequest";
import { GameRoomError, resolveGameRoomActor, type GameRoomActor } from "@/lib/multiplayer/server";
import { allowMultiplayerRequest } from "@/lib/security/multiplayerRateLimit";
import { canAccessArenaStudent, canAccessArenaTeacher, isArenaEnabled } from "./access";

export function arenaJson(value: object, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function arenaRequest(handler: () => Promise<NextResponse>, scope: "public" | "callback" = "public") {
  try {
    if (scope === "public") requireArenaEnabled();
    return await handler();
  }
  catch (error) {
    return error instanceof GameRoomError
      ? arenaJson({ message: error.message }, error.status)
      : arenaJson({ message: "Arena işlemi tamamlanamadı." }, 500);
  }
}

export function requireArenaEnabled() {
  if (!isArenaEnabled()) throw new GameRoomError(404, "Arena şu anda kapalı.");
}

export async function arenaActor(request: NextRequest, limit?: "create" | "join" | "action"): Promise<GameRoomActor> {
  if (request.method === "POST" && !isSameOriginRequest(request)) throw new GameRoomError(403, "Arena isteğinin kaynağı geçersiz.");
  if (limit && !allowMultiplayerRequest(request, limit)) throw new GameRoomError(429, "Çok fazla Arena isteği. Biraz sonra yeniden deneyin.");
  const actor = await resolveGameRoomActor(request);
  const allowed = actor.role === "teacher" ? canAccessArenaTeacher() : canAccessArenaStudent(actor.studentId);
  if (!allowed) throw new GameRoomError(404, "Arena erişimi açık değil.");
  return actor;
}

export async function arenaBody(request: NextRequest): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new GameRoomError(400, "Arena isteği geçersiz.");
  return body as Record<string, unknown>;
}
