"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import type { ArenaInput, ArenaEvent } from "@/lib/zihin-arenasi/simulation";
import type { ArenaControls, MatchView } from "./ArenaCanvas";
import type { NetworkGame } from "./network-motion";
import { BASES } from "@/lib/zihin-arenasi/neon-city";
import { ARENA_MODES, DEFAULT_ARENA_SETTINGS, deliveryAccuracy, isMemoryMode, type ArenaSettings } from "@/lib/zihin-arenasi/modes";
import ModePicker from "./ModePicker";
import styles from "./arena.module.css";

const ArenaCanvas = dynamic(() => import("./ArenaCanvas"), { ssr: false });
const INITIAL_VIEW: MatchView = {
  phase: "ready", seconds: 120, countdown: 3, target: "—", score: 0, correct: 0, wrong: 0,
  settings: DEFAULT_ARENA_SETTINGS, completedTasks: 0, longestTask: 0, loaded: false,
};

const feedback = {
  pickup: ["Kart alındı", 540], drop: ["Çarpışma · Kart düştü", 125], hit: ["Çarpışma · Toparlanıyor", 125],
  correct: ["Doğru teslim", 680], wrong: ["Yanlış teslim", 240],
} as const;

function Icon({ name }: { name: "sound" | "mute" | "fullscreen" | "exit" }) {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "fullscreen" && <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />}
    {name === "exit" && <path d="M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5" />}
    {(name === "sound" || name === "mute") && <path d="M4 9v6h4l5 4V5L8 9H4Z" />}
    {name === "sound" && <path d="M16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12" />}
    {name === "mute" && <path d="m16 10 4 4m0-4-4 4" />}
  </svg>;
}

export default function ArenaPrototype({ network, onRoom, initialSettings = DEFAULT_ARENA_SETTINGS }: {
  network?: NetworkGame; onRoom?: () => void; initialSettings?: ArenaSettings;
}) {
  const [view, setView] = useState<MatchView>(INITIAL_VIEW);
  const [settings, setSettings] = useState(initialSettings);
  const [muted, setMuted] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const [notice, setNotice] = useState<{ kind?: ArenaEvent["type"]; message: string } | null>(null);
  const shell = useRef<HTMLElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const mutedRef = useRef(true);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controls = useRef<ArenaControls | null>(null);
  const touch = useRef<ArenaInput>({ x: 0, y: 0 });
  const joystickPointer = useRef<number | null>(null);
  const [knob, setKnob] = useState<ArenaInput>({ x: 0, y: 0 });

  useEffect(() => {
    function syncFullscreen() {
      setExpanded(document.fullscreenElement === shell.current);
    }
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      if (audio.current) void audio.current.close().catch(() => undefined);
    };
  }, []);

  const onEvent = useCallback((event: ArenaEvent) => {
    const { type, points } = event;
    const [message, frequency] = feedback[type];
    const score = points === undefined ? "" : points > 0 ? ` · +${points}` : points < 0 ? ` · −${-points}` : " · +0";
    setNotice({ kind: type, message: (event.taskCompleted ? "Görev tamamlandı" : message) + score });
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 1550);
    const context = audio.current;
    if (mutedRef.current || !context || context.state !== "running") return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    const impact = type === "drop" || type === "hit";
    oscillator.type = impact ? "triangle" : "sine";
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * (type === "correct" ? 1.5 : impact ? 0.42 : 0.8), now + 0.16);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(impact ? 0.23 : 0.15, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.19);
    if (type === "correct") {
      const chime = context.createOscillator();
      const tail = context.createGain();
      chime.frequency.value = 1046;
      tail.gain.setValueAtTime(0.001, now + 0.08);
      tail.gain.exponentialRampToValueAtTime(0.1, now + 0.1);
      tail.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      chime.connect(tail).connect(context.destination);
      chime.start(now + 0.08);
      chime.stop(now + 0.31);
    }
  }, []);

  async function toggleSound() {
    if (!mutedRef.current) {
      mutedRef.current = true;
      setMuted(true);
      return;
    }
    if (!window.AudioContext) {
      setNotice({ message: "Bu tarayıcıda ses açılamadı." });
      return;
    }
    try {
      const context = audio.current ?? (audio.current = new AudioContext());
      // Set the intent immediately so rapid taps can still mute during resume.
      mutedRef.current = false;
      setMuted(false);
      await context.resume();
    } catch {
      mutedRef.current = true;
      setMuted(true);
      setNotice({ message: "Ses açılamadı." });
    }
  }

  async function toggleFullscreen() {
    if (fallbackFullscreen) {
      setFallbackFullscreen(false);
    } else if (document.fullscreenElement === shell.current) {
      await document.exitFullscreen().catch(() => undefined);
    } else {
      try {
        if (!shell.current?.requestFullscreen) throw new Error("Fullscreen unavailable");
        await shell.current.requestFullscreen();
      } catch {
        setFallbackFullscreen(true);
      }
    }
  }

  function moveJoystick(event: PointerEvent<HTMLDivElement>) {
    if (joystickPointer.current !== event.pointerId) return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - left - width / 2) / (width * 0.32);
    const y = (event.clientY - top - height / 2) / (height * 0.32);
    const length = Math.hypot(x, y);
    const limit = Math.max(length, 1);
    const normalized = length < 0.13 ? { x: 0, y: 0 } : { x: x / limit, y: y / limit };
    touch.current = normalized;
    setKnob(normalized);
  }

  function releaseJoystick(event: PointerEvent<HTMLDivElement>) {
    if (joystickPointer.current !== event.pointerId) return;
    joystickPointer.current = null;
    touch.current = { x: 0, y: 0 };
    setKnob(touch.current);
  }

  const clock = `${Math.floor(view.seconds / 60)}:${String(view.seconds % 60).padStart(2, "0")}`;
  const fullscreenActive = expanded || fallbackFullscreen;
  const spectator = network?.slot === null;
  const base = BASES[network?.slot ?? 1];
  const mode = view.loaded ? view.settings.mode : settings.mode;
  const memory = isMemoryMode(mode);
  const task = view.task;
  const reveal = task?.words;
  const progress = task ? `${mode === "sequence" ? Math.min(task.done + 1, task.total) : task.done}/${task.total}` : "—";
  return (
    <main ref={shell} className={`${styles.shell} ${network ? styles.networkShell : ""} ${fullscreenActive ? styles.expanded : ""} ${fallbackFullscreen ? styles.viewport : ""}`}>
      <div className={styles.layout}>
        <header className={styles.heading}>
          <div className={styles.brand}>
            <span className={styles.mark} aria-hidden="true"><span /></span>
            <div><h1>Zihin Arenası</h1><p>Neon Şehir <span aria-hidden="true">·</span> {ARENA_MODES[mode].label}{spectator ? " · Canlı izleme" : ""}</p></div>
          </div>
          <div className={styles.actions}>
            {!spectator && <button type="button" className={styles.iconButton} onClick={toggleSound} aria-label={muted ? "Sesi aç" : "Sesi kapat"} title={muted ? "Sesi aç" : "Sesi kapat"}><Icon name={muted ? "mute" : "sound"} /></button>}
            <button type="button" className={styles.iconButton} onClick={toggleFullscreen} aria-label={fullscreenActive ? "Tam ekrandan çık" : "Tam ekran"} title={fullscreenActive ? "Tam ekrandan çık" : "Tam ekran"}><Icon name={fullscreenActive ? "exit" : "fullscreen"} /></button>
          </div>
        </header>
        <dl className={`${styles.hud} ${spectator ? styles.spectatorHud : ""}`} aria-label="Maç durumu">
          {!spectator && <div className={`${styles.target} ${mode === "attention" ? styles.codeTarget : ""}`}><dt>{mode === "sequence" ? "Sıradaki adım" : memory ? "Görev ilerlemesi" : mode === "attention" ? "Hedef dizi" : "Hedef kelime"}</dt>
            <dd data-testid="arena-target">{memory ? progress : view.target}</dd></div>}
          <div className={view.seconds <= 15 ? styles.urgent : undefined}><dt>Süre</dt><dd data-testid="arena-clock">{clock}</dd></div>
          {!spectator && <>
            <div className={notice?.kind === "correct" ? styles.gain : notice?.kind === "wrong" ? styles.loss : undefined}><dt>Puan</dt><dd data-testid="arena-score">{view.score}</dd></div>
            <div className={styles.correct}><dt>Doğru</dt><dd>{view.correct}</dd></div>
            <div className={styles.wrong}><dt>Yanlış</dt><dd>{view.wrong}</dd></div>
          </>}
        </dl>
        <section className={styles.stage} aria-label="Neon Şehir oyun alanı">
          <ArenaCanvas controls={controls} touch={touch} onView={setView} onEvent={onEvent} network={network} settings={settings} />
          {view.phase === "ready" && !network && (
            <div className={styles.overlay}>
              <div className={`${styles.dialog} ${styles.setup}`}>
                <h2>Oyununu seç</h2>
                <ModePicker value={settings} onChange={(next) => { setView(INITIAL_VIEW); setSettings(next); }} />
                <button type="button" className={styles.play} disabled={!view.loaded} onClick={() => controls.current?.start()}>{!view.loaded ? "Yükleniyor…" : "Maçı başlat"}</button>
              </div>
            </div>
          )}
          {view.phase === "ready" && network && (
            <div className={styles.overlay}><div className={styles.dialog}><h2>Öğrenciler bağlanıyor</h2><p>Maç otomatik başlayacak.</p></div></div>
          )}
          {view.phase === "countdown" && <div className={styles.countdown} role="status" aria-label={`${view.countdown} saniye`}>{view.countdown}</div>}
          {view.phase === "playing" && reveal && task && (
            <div className={styles.overlay}>
              <section key={task.id} className={`${styles.dialog} ${styles.memoryTask}`} aria-label="Hafıza görevi">
                {task.id > 1 && <span className={styles.completedBadge}>✦ Görev tamamlandı</span>}
                <h2>{mode === "sequence" ? "Sırayı hatırla" : "Kelimeleri hatırla"}</h2>
                <p>Liste <strong data-testid="arena-reveal">{task.revealSeconds} sn</strong> sonra kapanacak.</p>
                <ol className={styles.taskWords}>
                  {reveal.map((word, index) => <li key={word}>
                    {mode === "sequence" && <span>{index + 1}</span>}{word}
                  </li>)}
                </ol>
              </section>
            </div>
          )}
          {view.phase === "finished" && (
            <div className={styles.overlay}>
              <div className={`${styles.dialog} ${styles.results}`}>
                <span className={styles.resultMark} aria-hidden="true">✦</span>
                <h2>Maç tamamlandı</h2>
                {spectator ? <p>Maç sonuçları sıralamada gösteriliyor.</p> : <>
                <p className={styles.finalScore}>{view.score} puan</p>
                <dl className={styles.resultStats}>
                  <div className={styles.correct}><dt>Doğru teslim</dt><dd>{view.correct}</dd></div>
                  <div className={styles.wrong}><dt>Yanlış teslim</dt><dd>{view.wrong}</dd></div>
                  <div><dt>Doğruluk</dt><dd>%{deliveryAccuracy(view.correct, view.wrong)}</dd></div>
                  <div><dt>Tamamlanan görev</dt><dd>{view.completedTasks}</dd></div>
                  {memory && <div className={styles.longest}><dt>{mode === "sequence" ? "En uzun dizi" : "En uzun liste"}</dt><dd>{view.longestTask} kelime</dd></div>}
                </dl>
                </>}
                {(!network || onRoom) && <button type="button" className={styles.play} onClick={network ? onRoom : () => controls.current?.restart()}>
                  {network ? "Odaya dön" : "Tekrar oyna"}
                </button>}
              </div>
            </div>
          )}
          {view.phase === "playing" && !reveal && !spectator && (
            <>
            <div className={styles.joystick} aria-hidden="true"
              onPointerDown={(event) => {
                if (joystickPointer.current !== null) return;
                joystickPointer.current = event.pointerId;
                event.currentTarget.setPointerCapture(event.pointerId);
                moveJoystick(event);
              }}
              onPointerMove={moveJoystick} onPointerUp={releaseJoystick}
              onPointerCancel={releaseJoystick} onLostPointerCapture={releaseJoystick}>
              <span style={{ transform: `translate(${knob.x * 65}%, ${knob.y * 65}%)` }} />
            </div>
            <button type="button" className={styles.pickupButton} disabled={!view.pickupWord}
              aria-label={view.pickupWord ? `${view.pickupWord} kartını al` : "Kart al"}
              onClick={() => controls.current?.pickup()}>Kart Al</button>
            </>
          )}
          <div className={styles.feedback} role="status" data-kind={view.phase === "playing" ? notice?.kind : undefined}>
            {view.phase === "playing" && notice?.message}
          </div>
        </section>
        {!spectator && <footer className={styles.footer}>
          <span><span className={styles.baseIndicator} aria-hidden="true" style={network ? { color: `#${base.color.toString(16)}` } : undefined}>{network ? "●" : "★"}</span> {base.name} üs</span>
          <span className={styles.keyboardHint}><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <span>veya yön tuşları · <kbd>E</kbd> Kart Al</span></span>
          <span className={styles.touchHint}>Hareket etmek için joystick’i sürükle</span>
        </footer>}
      </div>
    </main>
  );
}
