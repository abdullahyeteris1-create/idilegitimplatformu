"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { GameRoomRole } from "@/lib/multiplayer/types";
import type { BilgiKartingPlayerView, BilgiKartingSnapshot } from "@/lib/bilgi-karting/types";
import { getSnapshotSecondsLeft } from "@/lib/bilgi-karting/timer";

type ApiResult = { ok: boolean; message?: string; game?: BilgiKartingSnapshot };

const roomListPath = (role: GameRoomRole) => role === "teacher" ? "/ogretmen/idil-panel/oyun-odalari" : "/ogrenci/oyun-odalari";
const debugLog = (label: string, details: unknown) => {
  if (process.env.NODE_ENV === "development") console.info(`[BilgiKarting] ${label}`, details);
};

function RaceTrack({ players, questionIndex }: { players: BilgiKartingPlayerView[]; questionIndex: number }) {
  return (
    <section aria-label="Oyuncuların Bilgi Karting pisti" className="overflow-hidden rounded-3xl border border-indigo-200 bg-gradient-to-br from-sky-100 via-indigo-50 to-orange-50 p-4 shadow-inner [data-idil-theme=dark]:border-indigo-300/20 [data-idil-theme=dark]:from-slate-900 [data-idil-theme=dark]:via-indigo-950/60 [data-idil-theme=dark]:to-slate-900 sm:p-5 lg:col-span-2">
      <div className="mb-4 flex items-center justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-[.18em] text-indigo-700 [data-idil-theme=dark]:text-indigo-200">Grand Prix</p><h2 className="text-lg font-black">Soru {questionIndex + 1} · Yarış pisti</h2></div><span aria-hidden="true" className="rounded-lg bg-slate-900 px-2 py-1 text-xs font-black text-white">Bitiş çizgisi</span></div>
      <div className="space-y-3">
        {players.map((player, index) => <div key={player.id} className="rounded-2xl border border-white/70 bg-white/65 p-3 [data-idil-theme=dark]:border-white/10 [data-idil-theme=dark]:bg-black/20">
          <div className="mb-2 flex items-center justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-black">{player.displayName}{player.isSelf ? " · Sen" : ""}</p><p className="text-xs text-slate-600 [data-idil-theme=dark]:text-slate-300">{player.totalScore} puan · {player.correctCount} doğru</p></div><span className="shrink-0 rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-black text-indigo-800 [data-idil-theme=dark]:bg-indigo-400/15 [data-idil-theme=dark]:text-indigo-100">#{index + 1}</span></div>
          <div className="relative h-12 overflow-hidden rounded-xl border border-slate-300/70 bg-[repeating-linear-gradient(90deg,#334155_0_2px,transparent_2px_36px),linear-gradient(#475569_0_48%,#f8fafc_48%_52%,#475569_52%)] [data-idil-theme=dark]:border-slate-600" role="img" aria-label={`${player.displayName}: ${Math.round(player.position)} yüzde pist ilerlemesi`}>
            <div className="absolute inset-y-0 left-0 border-r-2 border-dashed border-white/70" />
            <div className="absolute inset-y-0 right-0 w-2 bg-[repeating-linear-gradient(0deg,#fff_0_5px,#111827_5px_10px)] opacity-90" />
            <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-white/40" />
            <span aria-hidden="true" className="absolute top-1/2 -translate-y-1/2 transition-[left] duration-700 ease-out motion-reduce:transition-none" style={{ left: `${Math.max(5, Math.min(95, player.position))}%` }}><span className="block h-5 w-9 rounded-xl border-2 border-white bg-gradient-to-r from-orange-500 to-rose-600 shadow-lg"><span className="mx-auto mt-0.5 block h-2 w-4 rounded bg-sky-100/90" /></span></span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 [data-idil-theme=dark]:bg-slate-700"><div className="h-full rounded-full bg-gradient-to-r from-sky-400 via-violet-500 to-orange-400 transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${player.position}%` }} /></div>
        </div>)}
      </div>
    </section>
  );
}

async function readGame(roomId: string): Promise<BilgiKartingSnapshot> {
  const response = await fetch(`/api/game-rooms/${roomId}/bilgi-karting`, { credentials: "same-origin", cache: "no-store" });
  const result = await response.json() as ApiResult;
  if (!response.ok || !result.ok || !result.game) throw new Error(result.message || "Bilgi Karting durumu yüklenemedi.");
  return result.game;
}

export function BilgiKartingMultiplayerClient({ roomId, role }: { roomId: string; role: GameRoomRole }) {
  const router = useRouter();
  const [game, setGame] = useState<BilgiKartingSnapshot | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState("CONNECTING");
  const [now, setNow] = useState(0);
  const snapshotReceivedAt = useRef<number | null>(null);
  const snapshotRequest = useRef(0);
  const lastTickAttempt = useRef<{ key: string; at: number } | null>(null);
  const answerLock = useRef<string | null>(null);
  const home = roomListPath(role);
  const applySnapshot = useCallback((next: BilgiKartingSnapshot) => {
    const receivedAt = performance.now();
    snapshotReceivedAt.current = receivedAt;
    setNow(receivedAt);
    setGame(next);
  }, []);

  const refresh = useCallback(async () => {
    const requestId = ++snapshotRequest.current;
    try {
      const next = await readGame(roomId);
      if (requestId !== snapshotRequest.current) return;
      debugLog("React snapshot state update", { roomId, phase: next.phase, questionIndex: next.questionIndex, players: next.players.map(({ id, answeredCurrentQuestion, totalScore, position }) => ({ id, answeredCurrentQuestion, totalScore, position })) });
      applySnapshot(next);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Yarış durumu yenilenemedi.");
    }
  }, [applySnapshot, roomId]);

  const mutate = useCallback(async (action: "answer" | "tick", detail: Record<string, number> = {}) => {
    const requestId = ++snapshotRequest.current;
    const response = await fetch(`/api/game-rooms/${roomId}/bilgi-karting`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...detail }),
    });
    const result = await response.json() as ApiResult;
    debugLog("answer HTTP response", { roomId, action, status: response.status, body: result });
    if (!response.ok || !result.ok || !result.game) throw new Error(result.message || "Yarış işlemi tamamlanamadı.");
    if (requestId !== snapshotRequest.current) return;
    applySnapshot(result.game);
    debugLog("React mutation state update", { roomId, action, phase: result.game.phase, questionIndex: result.game.questionIndex, players: result.game.players.map(({ id, answeredCurrentQuestion, totalScore, position }) => ({ id, answeredCurrentQuestion, totalScore, position })) });
    setMessage("");
  }, [applySnapshot, roomId]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!game) return;
    debugLog("React game state committed", { roomId, phase: game.phase, questionIndex: game.questionIndex, players: game.players.map(({ id, answeredCurrentQuestion, totalScore, position }) => ({ id, answeredCurrentQuestion, totalScore, position })) });
  }, [game, roomId]);

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const channel = client.channel(`game-room:${roomId}`);
    channel
      .on("broadcast", { event: "room_changed" }, (event) => { debugLog("Realtime answer/player update payload", { roomId, payload: event.payload }); void refresh(); })
      .subscribe((status) => {
        setRealtimeStatus(status);
        if (status === "SUBSCRIBED") void refresh();
      });
    return () => { void client.removeChannel(channel); };
  }, [refresh, roomId]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  const secondsLeft = useMemo(() => {
    if (!game || game.phase !== "race") return game?.secondsLeft ?? 15;
    const receivedAt = snapshotReceivedAt.current;
    return getSnapshotSecondsLeft(game.secondsLeft, receivedAt === null ? 0 : now - receivedAt);
  }, [game, now]);

  useEffect(() => {
    if (!game || game.phase !== "race" || secondsLeft > 0) return;
    const key = `${roomId}:${game.questionIndex}`;
    const attemptAt = performance.now();
    if (lastTickAttempt.current?.key === key && attemptAt - lastTickAttempt.current.at < 1000) return;
    lastTickAttempt.current = { key, at: attemptAt };
    void mutate("tick").catch((error) => setMessage(error instanceof Error ? error.message : "Soru süresi güncellenemedi."));
  }, [game, mutate, roomId, secondsLeft]);

  const answer = async (selected: number) => {
    const questionIndex = game?.questionIndex;
    const playerId = game?.players.find((player) => player.isSelf)?.id ?? null;
    debugLog("answer button clicked", { roomId, playerId, questionIndex, selected, phase: game?.phase, busy });
    if (!game || game.phase !== "race" || busy || answerLock.current === `${roomId}:${questionIndex}` || game.players.find((player) => player.isSelf)?.answeredCurrentQuestion) return;
    const lockKey = `${roomId}:${questionIndex}`;
    answerLock.current = lockKey;
    setBusy(true);
    try {
      await mutate("answer", { questionIndex: game.questionIndex, selected });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Yanıt kaydedilemedi.");
      await refresh();
    } finally {
      if (answerLock.current === lockKey) answerLock.current = null;
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    try {
      const response = await fetch(`/api/game-rooms/${roomId}/actions`, {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: role === "teacher" ? "close" : "leave" }),
      });
      const result = await response.json() as { ok?: boolean; message?: string };
      if (!response.ok || !result.ok) throw new Error(result.message || "Oda kapatılamadı.");
      router.replace(home);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Oda işlemi tamamlanamadı.");
      setBusy(false);
    }
  };

  if (!game) return <section className="mx-auto max-w-6xl rounded-[28px] border border-[var(--idil-border)] bg-[var(--idil-surface)] p-8 text-center text-[var(--idil-text)] shadow-lg" role="status">{message || "Bilgi Karting yükleniyor…"}</section>;
  const self = game.players.find((player) => player.isSelf);
  const currentQuestion = game.questions[game.questionIndex];
  const ranked = [...game.players].sort((a, b) => b.correctCount - a.correctCount || b.totalScore - a.totalScore || a.totalAnswerMs - b.totalAnswerMs);

  return (
    <section className="mx-auto max-w-6xl overflow-hidden rounded-[30px] border border-violet-300/70 bg-[radial-gradient(circle_at_92%_0%,rgba(217,70,239,.16),transparent_27%),linear-gradient(145deg,#fff,#f5f3ff)] text-slate-950 shadow-2xl [data-idil-theme=dark]:border-violet-400/30 [data-idil-theme=dark]:bg-[radial-gradient(circle_at_92%_0%,rgba(217,70,239,.18),transparent_27%),linear-gradient(145deg,#111827,#1e1b4b)] [data-idil-theme=dark]:text-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-violet-200/80 px-5 py-4 [data-idil-theme=dark]:border-white/10 md:px-8">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-orange-400 to-rose-500 text-xl font-black text-white shadow-lg" aria-hidden="true">BK</span>
          <div><p className="text-xs font-black uppercase tracking-[.2em] text-violet-700 [data-idil-theme=dark]:text-violet-300">Oyun Odaları · Canlı Yarış</p><h1 className="text-xl font-black md:text-2xl">Bilgi Karting</h1></div>
        </div>
        <div className="flex items-center gap-3">
          <span className={`rounded-full px-3 py-1.5 text-xs font-black ${realtimeStatus === "SUBSCRIBED" ? "bg-emerald-100 text-emerald-800 [data-idil-theme=dark]:bg-emerald-400/15 [data-idil-theme=dark]:text-emerald-200" : "bg-amber-100 text-amber-900 [data-idil-theme=dark]:bg-amber-400/15 [data-idil-theme=dark]:text-amber-200"}`}>{realtimeStatus === "SUBSCRIBED" ? "Canlı bağlı" : "Bağlanıyor"}</span>
          <button type="button" disabled={busy} onClick={() => void leave()} className="min-h-10 rounded-xl border border-[var(--idil-border)] bg-[var(--idil-surface)] px-3 text-sm font-bold text-[var(--idil-text)] transition hover:border-rose-400 hover:text-rose-700 disabled:opacity-50">{role === "teacher" ? "Yarışı kapat" : "Odadan ayrıl"}</button>
        </div>
      </header>

      {message ? <p className="mx-5 mt-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-900 [data-idil-theme=dark]:bg-rose-950/50 [data-idil-theme=dark]:text-rose-100 md:mx-8" role="alert">{message}</p> : null}

      <div className="px-5 py-5 md:px-8 md:py-7">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-xs font-black uppercase tracking-[.18em] text-slate-500 [data-idil-theme=dark]:text-slate-400">ODA KODU</p><p className="mt-1 text-3xl font-black tracking-[.16em] text-violet-800 [data-idil-theme=dark]:text-violet-200">{game.roomCode}</p></div>
          {game.phase === "race" ? <div className="flex items-center gap-3"><span className="text-sm font-bold text-slate-600 [data-idil-theme=dark]:text-slate-300">Soru {game.questionIndex + 1} / {game.questions.length}</span><span className={`grid size-14 place-items-center rounded-full border-4 text-xl font-black ${secondsLeft <= 5 ? "border-rose-500 text-rose-600" : "border-violet-500 text-violet-800 [data-idil-theme=dark]:text-violet-200"}`} aria-label={`${secondsLeft} saniye kaldı`}>{secondsLeft}</span></div> : null}
        </div>

        {game.phase === "lobby" ? (
          <div className="rounded-3xl border border-violet-200 bg-white/80 p-6 text-center [data-idil-theme=dark]:border-violet-400/20 [data-idil-theme=dark]:bg-slate-950/30">
            <h2 className="text-2xl font-black">Yarış başlamak üzere</h2><p className="mt-2 text-slate-600 [data-idil-theme=dark]:text-slate-300">Lobide oyuncular hazır olduktan sonra öğretmenin yarışı başlatır.</p>
          </div>
        ) : null}

        {game.phase === "race" && currentQuestion ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,.8fr)]">
            <RaceTrack players={game.players} questionIndex={game.questionIndex} />
            <article className="rounded-3xl border border-violet-200 bg-white/90 p-5 shadow-sm [data-idil-theme=dark]:border-violet-400/20 [data-idil-theme=dark]:bg-slate-950/35 md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-black text-violet-800 [data-idil-theme=dark]:bg-violet-400/15 [data-idil-theme=dark]:text-violet-200">{currentQuestion.category}</span><span className="text-xs font-bold uppercase tracking-wider text-slate-500 [data-idil-theme=dark]:text-slate-400">{currentQuestion.type === "Easy" ? "Kolay" : currentQuestion.type === "Medium" ? "Orta" : "Zor"}</span></div>
              <h2 className="mt-5 text-2xl font-black leading-tight md:text-3xl">{currentQuestion.question}</h2>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {currentQuestion.options.map((option, index) => <button key={`${index}-${option}`} type="button" disabled={role !== "student" || busy || Boolean(self?.answeredCurrentQuestion) || secondsLeft <= 0} onClick={() => void answer(index)} className="group flex min-h-14 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left font-bold text-slate-800 transition hover:-translate-y-0.5 hover:border-violet-500 hover:bg-violet-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-65 [data-idil-theme=dark]:border-slate-700 [data-idil-theme=dark]:bg-slate-900 [data-idil-theme=dark]:text-slate-100 [data-idil-theme=dark]:hover:bg-violet-950/50"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-100 text-sm font-black text-violet-800 group-hover:bg-violet-700 group-hover:text-white [data-idil-theme=dark]:bg-violet-400/15 [data-idil-theme=dark]:text-violet-200">{String.fromCharCode(65 + index)}</span><span>{option}</span></button>)}
              </div>
              {self?.answer ? <p className={`mt-5 rounded-xl px-4 py-3 text-sm font-black ${self.answer.correct ? "bg-emerald-100 text-emerald-900 [data-idil-theme=dark]:bg-emerald-400/15 [data-idil-theme=dark]:text-emerald-100" : "bg-amber-100 text-amber-900 [data-idil-theme=dark]:bg-amber-400/15 [data-idil-theme=dark]:text-amber-100"}`}>{self.answer.timedOut ? "Süre doldu · araç ilerlemedi" : self.answer.correct ? `Doğru! +${self.answer.points} puan · hız bonusu +${self.answer.speedBonus}` : "Yanlış yanıt · araç ilerlemedi"}</p> : null}
            </article>

            <aside className="rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-sm [data-idil-theme=dark]:border-white/10 [data-idil-theme=dark]:bg-slate-950/35">
              <div className="flex items-center justify-between"><h2 className="font-black">Anlık sıralama</h2><span className="text-xs font-bold text-slate-500 [data-idil-theme=dark]:text-slate-400">{game.players.length} oyuncu</span></div>
              <div className="mt-4 space-y-3">{ranked.map((player, index) => <div key={player.id} className="rounded-2xl border border-slate-100 p-3 [data-idil-theme=dark]:border-white/10"><div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-orange-400 to-rose-500 text-sm font-black text-white">{index + 1}</span><div className="min-w-0"><p className="truncate font-black">{player.displayName}{player.isSelf ? " · Sen" : ""}</p><p className="text-xs text-slate-500 [data-idil-theme=dark]:text-slate-400">{player.correctCount} doğru · {player.totalScore} puan</p></div></div><span className={`rounded-full px-2 py-1 text-[11px] font-black ${player.answeredCurrentQuestion ? "bg-emerald-100 text-emerald-800 [data-idil-theme=dark]:bg-emerald-400/15 [data-idil-theme=dark]:text-emerald-200" : "bg-slate-100 text-slate-600 [data-idil-theme=dark]:bg-slate-800 [data-idil-theme=dark]:text-slate-300"}`}>{player.answeredCurrentQuestion ? "Yanıtladı" : "Bekliyor"}</span></div><div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100 [data-idil-theme=dark]:bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-orange-400 via-rose-500 to-violet-600 transition-[width] duration-500" style={{ width: `${player.position}%` }} /></div></div>)}</div>
            </aside>
          </div>
        ) : null}

        {game.phase === "results" ? (
          <section className="mx-auto max-w-3xl rounded-3xl border border-orange-200 bg-white/90 p-5 shadow-lg [data-idil-theme=dark]:border-orange-300/20 [data-idil-theme=dark]:bg-slate-950/35 md:p-8">
            <div className="text-center"><span className="mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-orange-400 to-rose-500 text-xl font-black text-white">1.</span><p className="mt-4 text-xs font-black uppercase tracking-[.2em] text-orange-700 [data-idil-theme=dark]:text-orange-300">Yarış tamamlandı</p><h2 className="mt-1 text-3xl font-black">Podyum</h2></div>
            <ol className="mt-6 space-y-3">{ranked.map((player, index) => <li key={player.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${index === 0 ? "border-orange-300 bg-orange-50 [data-idil-theme=dark]:border-orange-300/30 [data-idil-theme=dark]:bg-orange-300/10" : "border-slate-200 [data-idil-theme=dark]:border-white/10"}`}><div className="flex items-center gap-3"><span className="font-black text-violet-800 [data-idil-theme=dark]:text-violet-200">{index + 1}.</span><div><p className="font-black">{player.displayName}{player.isSelf ? " · Sen" : ""}</p><p className="text-xs text-slate-500 [data-idil-theme=dark]:text-slate-400">{player.correctCount} doğru · {(player.totalAnswerMs / 1000).toFixed(1)} sn</p></div></div><strong className="text-lg font-black text-violet-800 [data-idil-theme=dark]:text-violet-200">{player.totalScore} puan</strong></li>)}</ol>
            <button type="button" disabled={busy} onClick={() => void leave()} className="mt-6 min-h-12 w-full rounded-2xl bg-gradient-to-r from-violet-700 to-fuchsia-600 px-5 font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-50">{role === "teacher" ? "Odayı kapat" : "Oyun Odalarına dön"}</button>
          </section>
        ) : null}

        {game.phase === "closed" ? <section className="rounded-3xl border border-slate-200 bg-white/80 p-8 text-center [data-idil-theme=dark]:border-white/10 [data-idil-theme=dark]:bg-slate-950/30"><h2 className="text-2xl font-black">Oyun odası kapandı</h2><button type="button" onClick={() => router.replace(home)} className="mt-5 min-h-11 rounded-xl bg-violet-700 px-5 font-black text-white">Oyun Odalarına dön</button></section> : null}
      </div>
    </section>
  );
}
