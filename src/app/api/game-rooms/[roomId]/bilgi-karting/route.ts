import { NextRequest, NextResponse } from "next/server";
import { advanceBilgiKartingTimer, getBilgiKartingSnapshot, submitBilgiKartingAnswer } from "@/lib/bilgi-karting/server";
import { GameRoomError, isGameRoomId, resolveGameRoomActor } from "@/lib/multiplayer/server";
import { allowMultiplayerRequest } from "@/lib/security/multiplayerRateLimit";

type Context = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: Context) {
  try {
    const actor = await resolveGameRoomActor(request);
    const { roomId } = await context.params;
    if (!isGameRoomId(roomId)) throw new GameRoomError(400, "Oda kimliği geçersiz.");
    const game = await getBilgiKartingSnapshot(actor, roomId);
    return NextResponse.json({ ok: true, game }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const failure = error instanceof GameRoomError ? error : new GameRoomError(500, "Bilgi Karting durumu yüklenemedi.");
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
      await submitBilgiKartingAnswer(actor, roomId, body.questionIndex, body.selected);
    } else if (body.action === "tick") {
      await advanceBilgiKartingTimer(actor, roomId);
    } else {
      throw new GameRoomError(400, "Oyun işlemi geçersiz.");
    }

    const game = await getBilgiKartingSnapshot(actor, roomId);
    return NextResponse.json({ ok: true, game }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const failure = error instanceof GameRoomError ? error : new GameRoomError(500, "Bilgi Karting işlemi tamamlanamadı.");
    return NextResponse.json({ ok: false, message: failure.message }, { status: failure.status, headers: { "Cache-Control": "no-store" } });
  }
}
