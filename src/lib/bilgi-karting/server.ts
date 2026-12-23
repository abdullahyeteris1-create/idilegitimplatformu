import "server-only";

import { getGameRoomView, type GameRoomActor, GameRoomError, notifyGameRoomChange } from "@/lib/multiplayer/server";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { BILGI_KARTING_GAME_TYPE } from "@/lib/multiplayer/gameTypes";
import type { BilgiKartingAnswerView, BilgiKartingPhase, BilgiKartingQuestionView, BilgiKartingSnapshot } from "./types";

const GAME_TABLE = "bilgi_karting_games";
const ANSWERS_TABLE = "bilgi_karting_answers";
const SECONDS_PER_QUESTION = 15;
const debugLog = (label: string, details: unknown) => {
  if (process.env.NODE_ENV === "development") console.info(`[BilgiKarting] ${label}`, details);
};
const debugError = (label: string, details: unknown) => {
  if (process.env.NODE_ENV === "development") console.error(`[BilgiKarting] ${label}`, details);
};

function db() {
  const client = getSupabaseServiceRoleClient();
  if (!client) throw new GameRoomError(500, "Bilgi Karting servisi kullanılamıyor.");
  return client;
}

function mapKartingError(error: { message?: string } | null): never {
  const value = error?.message ?? "";
  const messages: Record<string, [number, string]> = {
    wrong_game_type: [409, "Bu oda Bilgi Karting için oluşturulmamış."],
    room_not_waiting: [409, "Oyun odası artık başlatılamaz."],
    not_enough_players: [409, "Yarışı başlatmak için en az iki oyuncu gerekir."],
    too_many_players: [409, "Bilgi Karting en fazla altı oyuncuyla oynanabilir."],
    players_not_ready: [409, "Yarışı başlatmak için tüm oyuncular hazır olmalı."],
    question_not_active: [409, "Bu soru artık yanıtlanamıyor."],
    answer_already_submitted: [409, "Bu soru için yanıtın zaten kaydedildi."],
    invalid_answer: [400, "Yanıt seçimi geçersiz."],
    game_not_found: [404, "Bilgi Karting oyunu bulunamadı."],
    player_not_in_room: [403, "Bu odanın aktif oyuncusu değilsin."],
  };
  const match = Object.entries(messages).find(([key]) => value.includes(key));
  throw new GameRoomError(match?.[1][0] ?? 500, match?.[1][1] ?? "Bilgi Karting işlemi tamamlanamadı.");
}

async function assertKartingRoom(actor: GameRoomActor, roomId: string) {
  const room = await getGameRoomView(actor, roomId);
  if (room.gameType !== BILGI_KARTING_GAME_TYPE) throw new GameRoomError(409, "Bu oda Bilgi Karting için oluşturulmamış.");
  return room;
}

export async function getBilgiKartingSnapshot(actor: GameRoomActor, roomId: string): Promise<BilgiKartingSnapshot> {
  const room = await assertKartingRoom(actor, roomId);
  const client = db();
  const { data: game, error: gameError } = await client
    .from(GAME_TABLE)
    .select("phase,questions,question_index,question_started_at")
    .eq("room_id", roomId)
    .maybeSingle();
  if (gameError) throw new GameRoomError(500, "Bilgi Karting durumu yüklenemedi.");
  if (!game) throw new GameRoomError(409, "Bilgi Karting henüz başlatılmadı.");

  const { data: answers, error: answersError } = await client
    .from(ANSWERS_TABLE)
    .select("player_id,question_index,selected,correct,points,speed_bonus,elapsed_ms,timed_out")
    .eq("room_id", roomId);
  if (answersError) throw new GameRoomError(500, "Yarış sonuçları yüklenemedi.");

  const phase = game.phase as BilgiKartingPhase;
  const questionIndex = Number(game.question_index);
  const questionStartedAt = game.question_started_at ? new Date(String(game.question_started_at)).getTime() : Date.now();
  const secondsLeft = phase === "race"
    ? Math.max(0, Math.min(SECONDS_PER_QUESTION, SECONDS_PER_QUESTION - Math.floor((Date.now() - questionStartedAt) / 1000)))
    : SECONDS_PER_QUESTION;
  const storedQuestions = Array.isArray(game.questions) ? game.questions as Array<Record<string, unknown>> : [];
  const questions: BilgiKartingQuestionView[] = storedQuestions.map((question) => ({
    id: Number(question.id),
    type: question.type === "Medium" || question.type === "Hard" ? question.type : "Easy",
    category: String(question.category ?? "Genel Kültür"),
    question: String(question.question ?? ""),
    options: Array.isArray(question.options) && question.options.length === 4
      ? question.options.map(String) as BilgiKartingQuestionView["options"]
      : ["A", "B", "C", "D"],
  }));

  const answerRows = (answers ?? []) as Array<{
    player_id: string; question_index: number; selected: number | null; correct: boolean;
    points: number; speed_bonus: number; elapsed_ms: number; timed_out: boolean;
  }>;
  const players = room.players
    .filter((player) => player.memberStatus === "active")
    .map((player) => {
      const playerAnswers = answerRows.filter((answer) => answer.player_id === player.id);
      const current = playerAnswers.find((answer) => answer.question_index === questionIndex);
      const projected: BilgiKartingAnswerView | null = player.isSelf && current ? {
        questionIndex: current.question_index,
        selected: current.selected,
        correct: current.correct,
        points: current.points,
        speedBonus: current.speed_bonus,
        elapsedMs: current.elapsed_ms,
        timedOut: current.timed_out,
      } : null;
      const correctAnswers = playerAnswers.filter((answer) => answer.correct);
      const totalScore = playerAnswers.reduce((sum, answer) => sum + answer.points, 0);
      const position = Math.min(92, 3 + correctAnswers.reduce((sum, answer) => sum + 5 + answer.speed_bonus / 12, 0));
      return {
        id: player.id,
        displayName: player.displayName,
        avatarUrl: player.avatarUrl,
        isSelf: player.isSelf,
        isReady: player.isReady,
        answeredCurrentQuestion: Boolean(current),
        answer: projected,
        correctCount: correctAnswers.length,
        totalScore,
        totalAnswerMs: playerAnswers.reduce((sum, answer) => sum + answer.elapsed_ms, 0),
        position,
      };
    });

  return { roomId, roomCode: room.roomCode, phase, isHost: actor.role === "teacher", questionIndex, questionStartedAt, secondsLeft, questions, players };
}

export async function submitBilgiKartingAnswer(actor: GameRoomActor, roomId: string, questionIndex: number, selected: number) {
  if (actor.role !== "student") throw new GameRoomError(403, "Yalnızca öğrenci oyuncular yanıt verebilir.");
  const room = await assertKartingRoom(actor, roomId);
  const playerId = room.players.find((player) => player.isSelf)?.id ?? null;
  if (!Number.isInteger(questionIndex) || !Number.isInteger(selected) || selected < 0 || selected > 3) {
    throw new GameRoomError(400, "Yanıt seçimi geçersiz.");
  }
  debugLog("answer RPC request", { roomId, playerId, studentId: actor.studentId, questionIndex, selected });
  const { data, error } = await db().rpc("submit_bilgi_karting_answer_v1", {
    p_room_id: roomId,
    p_student_id: actor.studentId,
    p_question_index: questionIndex,
    p_selected: selected,
  });
  if (error) {
    debugError("Supabase answer RPC error", { roomId, playerId, studentId: actor.studentId, questionIndex, selected, error });
    mapKartingError(error);
  }
  debugLog("answer RPC saved", { roomId, playerId, questionIndex, result: data });
  await notifyGameRoomChange(roomId, "bilgi_karting_answer", { playerId, questionIndex });
  return data;
}

export async function advanceBilgiKartingTimer(actor: GameRoomActor, roomId: string) {
  await assertKartingRoom(actor, roomId);
  const { data, error } = await db().rpc("tick_bilgi_karting_game_v1", {
    p_room_id: roomId,
    p_student_id: actor.role === "student" ? actor.studentId : null,
    p_host_session_hash: actor.role === "teacher" ? actor.ownerHash : null,
  });
  if (error) mapKartingError(error);
  if (data === true || (data && typeof data === "object" && "changed" in data && data.changed === true)) {
    await notifyGameRoomChange(roomId, "bilgi_karting_tick");
  }
  return data;
}
