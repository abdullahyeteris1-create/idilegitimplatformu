"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { ArenaInput, ArenaEvent } from "@/lib/zihin-arenasi/simulation";
import type { ArenaControls, MatchView } from "./ArenaCanvas";
import type { NetworkGame } from "./network-motion";
import { BASES } from "@/lib/zihin-arenasi/neon-city";
import { ARENA_MODES, DEFAULT_ARENA_SETTINGS, deliveryAccuracy, isMemoryMode, type ArenaSettings } from "@/lib/zihin-arenasi/modes";
import type { ArenaResult } from "@/lib/zihin-arenasi/network";
import { ARENA_SOUND_STORAGE_KEY, DEFAULT_ARENA_SOUND_PREFERENCES, parseArenaSoundPreferences, type ArenaSoundPreferences } from "@/lib/zihin-arenasi/sound-preferences";
import { normalizeJoystickInput, type JoystickCorner } from "@/lib/zihin-arenasi/touch-controls";
import { ArenaAudio } from "./audio";
import ModePicker from "./ModePicker";
import styles from "./arena.module.css";

const ArenaCanvas = dynamic(() => import("./ArenaCanvas"), { ssr: false });
const INITIAL_VIEW: MatchView = {
  phase: "ready", seconds: 120, countdown: 3, target: "—", score: 0, correct: 0, wrong: 0,
  settings: DEFAULT_ARENA_SETTINGS, completedTasks: 0, longestTask: 0, loaded: false,
};

const feedback: Record<ArenaEvent["type"], string> = {
  pickup: "Kart alındı", drop: "Çarpışma · Kart düştü", hit: "Çarpışma · Toparlanıyor",
  correct: "Doğru teslim", wrong: "Yanlış teslim",
} as const;

function Icon({ name }: { name: "sound" | "mute" | "fullscreen" | "exit" | "settings" }) {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "fullscreen" && <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />}
    {name === "exit" && <path d="M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5" />}
    {name === "settings" && <><circle cx="12" cy="12" r="3"/><path d="m19 13 .1.1 1 .8-.9 1.7-1.3-.4a6 6 0 0 1-1.2.7l-.3 1.4h-1.9l-.3-1.4a6 6 0 0 1-1.2-.7l-1.3.4-.9-1.7 1-.8a6 6 0 0 1 0-1.4l-1-.8.9-1.7 1.3.4a6 6 0 0 1 1.2-.7l.3-1.4h1.9l.3 1.4a6 6 0 0 1 1.2.7l1.3-.4.9 1.7-1 .8a6 6 0 0 1 0 1.4Z"/></>}
    {(name === "sound" || name === "mute") && <path d="M4 9v6h4l5 4V5L8 9H4Z" />}
    {name === "sound" && <path d="M16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12" />}
    {name === "mute" && <path d="m16 10 4 4m0-4-4 4" />}
  </svg>;
}

export default function ArenaPrototype({ network, onRoom, initialSettings = DEFAULT_ARENA_SETTINGS, results }: {
  network?: NetworkGame; onRoom?: () => void; initialSettings?: ArenaSettings; results?: ArenaResult[];
}) {
  const [view, setView] = useState<MatchView>(INITIAL_VIEW);
  const [settings, setSettings] = useState(initialSettings);
  const [audioPrefs, setAudioPrefs] = useState(DEFAULT_ARENA_SOUND_PREFERENCES);
  const [audioSettingsOpen, setAudioSettingsOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const [notice, setNotice] = useState<{ kind?: ArenaEvent["type"]; message: string } | null>(null);
  const shell = useRef<HTMLElement>(null);
  const audio = useRef<ArenaAudio | null>(null);
  const audioPrefsRef = useRef(audioPrefs);
  const soundPrefsReady = useRef(false);
  const reducedMotion = useRef(false);
  const lastAudioView = useRef({ phase: "ready" as MatchView["phase"], seconds: 120 });
  const resultsRef = useRef(results);
  const slotRef = useRef(network?.slot);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controls = useRef<ArenaControls | null>(null);
  const touch = useRef<ArenaInput>({ x: 0, y: 0 });
  const joystickPointer = useRef<number | null>(null);
  const joystickKnob = useRef<HTMLSpanElement>(null);
  const [joystickCorner, setJoystickCorner] = useState<JoystickCorner>("bottom-left");

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      let restored = DEFAULT_ARENA_SOUND_PREFERENCES;
      try { restored = parseArenaSoundPreferences(window.localStorage.getItem(ARENA_SOUND_STORAGE_KEY)); }
      catch { /* local storage may be unavailable in private browser modes */ }
      soundPrefsReady.current = true;
      setAudioPrefs(restored);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    resultsRef.current = results;
    slotRef.current = network?.slot;
    reducedMotion.current = audioPrefs.reducedMotion;
    audioPrefsRef.current = audioPrefs;
  }, [results, network?.slot, audioPrefs]);

  useEffect(() => {
    if (!soundPrefsReady.current) return;
    try { window.localStorage.setItem(ARENA_SOUND_STORAGE_KEY, JSON.stringify(audioPrefs)); }
    catch { /* sound settings remain available for this match */ }
    audio.current?.setPreferences(audioPrefs);
  }, [audioPrefs]);

  useEffect(() => {
    function syncFullscreen() {
      setExpanded(document.fullscreenElement === shell.current);
    }
    const unlock = () => {
      const engine = audio.current ?? (audio.current = new ArenaAudio());
      engine.setPreferences(audioPrefsRef.current);
      void engine.unlock().catch(() => undefined);
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      audio.current?.dispose();
    };
  }, []);

  const onEvent = useCallback((event: ArenaEvent) => {
    const { type, points } = event;
    const message = feedback[type];
    const score = points === undefined ? "" : points > 0 ? ` · +${points}` : points < 0 ? ` · −${-points}` : " · +0";
    setNotice({ kind: type, message: (event.taskCompleted ? "Görev tamamlandı" : message) + score });
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 1550);
    audio.current?.play(type === "drop" ? "hit" : type);
  }, []);

  const onView = useCallback((snapshot: MatchView) => {
    const previous = lastAudioView.current;
    setView(snapshot);
    if (previous.phase === "countdown" && snapshot.phase === "playing") audio.current?.play("start");
    if (previous.phase === "playing" && snapshot.phase === "playing" && snapshot.seconds <= 5 && snapshot.seconds < previous.seconds) {
      audio.current?.play("countdown");
    }
    if (previous.phase !== "finished" && snapshot.phase === "finished") {
      const slot = slotRef.current;
      const winner = resultsRef.current?.[0]?.slot === slot || slot === undefined && snapshot.correct > 0;
      audio.current?.play(winner ? "win" : "finish");
    }
    lastAudioView.current = { phase: snapshot.phase, seconds: snapshot.seconds };
  }, []);

  function toggleSound() {
    const master = audioPrefs.master > 0 ? 0 : DEFAULT_ARENA_SOUND_PREFERENCES.master;
    setAudioPrefs((current) => ({ ...current, master }));
    if (master > 0) {
      const engine = audio.current ?? (audio.current = new ArenaAudio());
      engine.setPreferences({ ...audioPrefs, master });
      void engine.unlock().catch(() => setNotice({ message: "Ses açılamadı." }));
    }
  }

  function updateSoundPreference<K extends keyof ArenaSoundPreferences>(key: K, value: ArenaSoundPreferences[K]) {
    setAudioPrefs((current) => ({ ...current, [key]: value }));
  }

  const onJoystickCorner = useCallback((corner: JoystickCorner) => {
    if (joystickPointer.current !== null) return;
    setJoystickCorner((current) => current === corner ? current : corner);
  }, []);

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
    const normalized = normalizeJoystickInput(event.clientX - left, event.clientY - top, width, height);
    touch.current = normalized;
    if (joystickKnob.current) {
      joystickKnob.current.style.transform = `translate(${normalized.x * 65}%, ${normalized.y * 65}%)`;
    }
  }

  function releaseJoystick(event: PointerEvent<HTMLDivElement>) {
    if (joystickPointer.current !== event.pointerId) return;
    joystickPointer.current = null;
    touch.current = { x: 0, y: 0 };
    if (joystickKnob.current) joystickKnob.current.style.transform = "";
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
  const podium = results?.slice(0, 3) ?? [];
  return (
    <main ref={shell} className={`${styles.shell} ${network ? styles.networkShell : ""} ${fullscreenActive ? styles.expanded : ""} ${fallbackFullscreen ? styles.viewport : ""} ${audioPrefs.reducedMotion ? styles.reducedMotion : ""}`}>
      <div className={styles.layout}>
        <header className={styles.heading}>
          <div className={styles.brand}>
            <span className={styles.mark} aria-hidden="true"><span /></span>
            <div><h1>Zihin Arenası</h1><p>Neon Şehir <span aria-hidden="true">·</span> {ARENA_MODES[mode].label}{spectator ? " · Canlı izleme" : ""}</p></div>
          </div>
          <div className={styles.actions}>
            {!spectator && <div className={styles.audioControls}>
              <button type="button" className={styles.iconButton} onClick={toggleSound} aria-label={audioPrefs.master ? "Sesi kapat" : "Sesi aç"} title={audioPrefs.master ? "Sesi kapat" : "Sesi aç"}>
                <Icon name={audioPrefs.master ? "sound" : "mute"} />
              </button>
              <button type="button" className={styles.iconButton} onClick={() => setAudioSettingsOpen((open) => !open)} aria-label="Ses ve hareket ayarları" aria-expanded={audioSettingsOpen} aria-controls="arena-audio-settings">
                <Icon name="settings" />
              </button>
              {audioSettingsOpen && <fieldset id="arena-audio-settings" className={styles.audioPanel}>
                <legend>Ses ve hareket</legend>
                <label>Genel ses <span>{Math.round(audioPrefs.master * 100)}%</span>
                  <input type="range" min="0" max="1" step="0.05" value={audioPrefs.master} onChange={(event) => updateSoundPreference("master", Number(event.target.value))} />
                </label>
                <label>Efekt sesi <span>{Math.round(audioPrefs.effects * 100)}%</span>
                  <input type="range" min="0" max="1" step="0.05" value={audioPrefs.effects} onChange={(event) => updateSoundPreference("effects", Number(event.target.value))} />
                </label>
                <label className={styles.toggleSetting}><input type="checkbox" checked={audioPrefs.ambience} onChange={(event) => updateSoundPreference("ambience", event.target.checked)} /> Şehir ambiyansı</label>
                <label className={styles.toggleSetting}><input type="checkbox" checked={audioPrefs.reducedMotion} onChange={(event) => updateSoundPreference("reducedMotion", event.target.checked)} /> Azaltılmış animasyon</label>
              </fieldset>}
            </div>}
            <button type="button" className={styles.iconButton} onClick={toggleFullscreen} aria-label={fullscreenActive ? "Tam ekrandan çık" : "Tam ekran"} title={fullscreenActive ? "Tam ekrandan çık" : "Tam ekran"}><Icon name={fullscreenActive ? "exit" : "fullscreen"} /></button>
          </div>
        </header>
        <dl className={`${styles.hud} ${spectator ? styles.spectatorHud : ""}`} aria-label="Maç durumu">
          {!spectator && <div className={`${styles.target} ${mode === "attention" ? styles.codeTarget : ""}`}><dt>{mode === "sequence" ? "Sıradaki adım" : memory ? "Görev ilerlemesi" : mode === "attention" ? "Hedef dizi" : "Hedef kelime"}</dt>
            <dd data-testid="arena-target">{memory ? progress : view.target}</dd></div>}
          <div className={view.seconds <= 15 ? styles.urgent : undefined}><dt>Süre</dt><dd data-testid="arena-clock">{clock}</dd></div>
          {!spectator && <>
            <div className={notice?.kind === "correct" ? styles.gain : notice?.kind === "wrong" ? styles.loss : undefined}><dt>Puan</dt><dd key={view.score} data-testid="arena-score">{view.score}</dd></div>
            <div className={styles.correct}><dt>Doğru</dt><dd>{view.correct}</dd></div>
            <div className={styles.wrong}><dt>Yanlış</dt><dd>{view.wrong}</dd></div>
          </>}
        </dl>
        <section className={styles.stage} aria-label="Neon Şehir oyun alanı">
          <ArenaCanvas controls={controls} touch={touch} onView={onView} onEvent={onEvent} network={network} settings={settings} reducedMotion={reducedMotion} onJoystickCorner={onJoystickCorner} />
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
                <div className={styles.confetti} aria-hidden="true">{Array.from({ length: 14 }, (_, index) => <span key={index} style={{ "--i": index } as CSSProperties} />)}</div>
                <span className={styles.resultMark} aria-hidden="true">✦</span>
                <h2>Maç tamamlandı</h2>
                {podium.length > 0 && <ol className={styles.podium} aria-label="Kazananlar kürsüsü">
                  {podium.map((entry, index) => <li key={entry.slot} className={`${styles.podiumEntry} ${styles[`podiumRank${index + 1}`]}`}>
                    <span className={styles.medal} aria-label={`${index + 1}. sıra`}>{["🥇", "🥈", "🥉"][index]}</span>
                    <strong>{entry.name}</strong><span>{entry.score} puan</span>
                    <span className={styles.podiumStep}>{index + 1}</span>
                  </li>)}
                </ol>}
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
            <div className={styles.joystick} data-corner={joystickCorner} aria-label="Sanal hareket joystick’i"
              onPointerDown={(event) => {
                if (joystickPointer.current !== null) return;
                joystickPointer.current = event.pointerId;
                event.currentTarget.setPointerCapture(event.pointerId);
                moveJoystick(event);
              }}
              onPointerMove={moveJoystick} onPointerUp={releaseJoystick}
              onPointerCancel={releaseJoystick} onLostPointerCapture={releaseJoystick}>
              <span ref={joystickKnob} />
            </div>
          )}
          <div className={styles.feedback} role="status" data-kind={view.phase === "playing" ? notice?.kind : undefined}>
            {view.phase === "playing" && notice?.message}
          </div>
        </section>
        {!spectator && <footer className={styles.footer}>
          <span><span className={styles.baseIndicator} aria-hidden="true" style={network ? { color: `#${base.color.toString(16)}` } : undefined}>{network ? "●" : "★"}</span> {base.name} üs</span>
          <span className={styles.keyboardHint}><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <span>veya yön tuşları</span></span>
          <span className={styles.touchHint}>Hareket etmek için joystick’i sürükle</span>
        </footer>}
      </div>
    </main>
  );
}
