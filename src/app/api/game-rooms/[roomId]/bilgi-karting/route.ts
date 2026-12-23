import { NextRequest, NextResponse } from "next/server";
import { advanceBilgiKartingTimer, getBilgiKartingSnapshot, submitBilgiKartingAnswer } from "@/lib/bilgi-karting/server";
import { GameRoomError, isGameRoomId, resolveGameRoomActor } from "@/lib/multiplayer/server";
import { allowMultiplayerRequest } from "@/lib/security/multiplayerRateLimit";

type Context = { params: Promise<{ roomId: string }> };
const debugLog = (label: string, details: unknown) => {
  if (process.env.NODE_ENV === "development") console.info(`[BilgiKarting] ${label}`, details);
};
const debugError = (label: string, details: unknown) => {
  if (process.env.NODE_ENV === "development") console.error(`[BilgiKarting] ${label}`, details);
};

export async function GET(request: NextRequest, context: Context) {
  try {
    const actor = await resolveGameRoomActor(request);
    const { roomId } = await context.params;
    if (!isGameRoomId(roomId)) throw new GameRoomError(400, "Oda kimliği geçersiz.");
    const game = await getBilgiKartingSnapshot(actor, roomId);
    return NextResponse.json({ ok: true, game }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const failure = error instanceof GameRoomError ? error : new GameRoomError(500, "Bilgi Karting durumu yüklenemedi.");
    debugError("snapshot GET failed", { status: failure.status, message: failure.message, error });
    return NextResponse.json({ ok: false, message: failure.message }, { status: failure.status, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: NextRequest, context: Context) {
  try {
    if (!allowMultiplayerRequest(request, "action")) return NextResponse.json({ ok: false, message: "Çok fazla oyun işlemi. Lütfen biraz bekleyin." }, { status: 429 });
    const actor = await resolveGameRoomActor(request);
    const { roomId } = await context.params;
    if (!isGameRoomId(roomId)) throw new GameRoomError(400, "Oda kimliği geçersiz.");
    const body = await request.json().catch(() => ({})) as { action?: unknown; questionIndex?: unknown; selected?: unknown };

    if (body.action === "answer") {
      if (typeof body.questionIndex !== "number" || typeof body.selected !== "number") throw new GameRoomError(400, "Yanıt seçimi geçersiz.");
      debugLog("HTTP answer request", { roomId, studentId: actor.role === "student" ? actor.studentId : null, questionIndex: body.questionIndex, selected: body.selected });
      await submitBilgiKartingAnswer(actor, roomId, body.questionIndex, body.selected);
    } else if (body.action === "tick") {
      await advanceBilgiKartingTimer(actor, roomId);
    } else {
      throw new GameRoomError(400, "Oyun işlemi geçersiz.");
    }

    const game = await getBilgiKartingSnapshot(actor, roomId);
    if (body.action === "answer") debugLog("HTTP answer response", { roomId, status: 200, phase: game.phase, questionIndex: game.questionIndex, players: game.players.map(({ id, answeredCurrentQuestion, totalScore, position }) => ({ id, answeredCurrentQuestion, totalScore, position })) });
    return NextResponse.json({ ok: true, game }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const failure = error instanceof GameRoomError ? error : new GameRoomError(500, "Bilgi Karting işlemi tamamlanamadı.");
    debugError("HTTP answer failed", { status: failure.status, message: failure.message, error });
    return NextResponse.json({ ok: false, message: failure.message }, { status: failure.status, headers: { "Cache-Control": "no-store" } });
  }
}
