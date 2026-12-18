"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { ExerciseNavigationControls } from "@/components/exercises/ExerciseNavigationControls";
import { useEducationProgramExerciseRunning } from "@/components/education-programs/EducationProgramExerciseChrome";
import {
  calculateNet,
  generateCountingRound,
  getNextLevel,
  getNextCountingTotals,
  getRoundDurationBySpeed,
  shouldLevelUp,
  type CountingDifficulty,
  type CountingMode,
  type CountingRound,
} from "@/lib/exercise-engine/letterNumberCountingFocus";
import { saveExerciseResultSecure, type SecureExerciseResultInput } from "@/lib/results/secureResultStorage";
import { useAssignedDurationSeconds, useIsAssignmentMode } from "@/components/assignments/AssignmentTaskProvider";
import type { EducationProgramExerciseLaunchProps } from "@/lib/education-programs/exerciseLaunchProps";
import { pickEducationProgramSettingOption } from "@/lib/education-programs/exerciseSettingsSchemas";
import { useEducationProgramTaskCompletion } from "@/lib/education-programs/useEducationProgramTaskCompletion";
import {
  FullscreenExerciseIntro,
  FullscreenExerciseShell,
  FULLSCREEN_TOUCH_STYLE,
} from "@/components/exercises/FullscreenExerciseShell";
import { useIdilTheme } from "@/components/theme/IdilThemeProvider";
import styles from "@/components/exercises/counting-focus-theme.module.css";

type ExercisePhase = "setup" | "ready" | "running" | "feedback" | "paused" | "completed";
type FeedbackTone = "ok" | "bad" | "info";
type SaveStatus = "idle" | "saving" | "success" | "error";

type FeedbackState = {
  tone: FeedbackTone;
  message: string;
};

type CountingResult = {
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalRounds: number;
  net: number;
  score: number;
  successRate: number;
  reachedLevel: number;
  levelUpCount: number;
};

const SPEED_OPTIONS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const MODE_OPTIONS: CountingMode[] = ["letters", "numbers", "mixed"];
const DIFFICULTY_OPTIONS: CountingDifficulty[] = ["normal", "hard"];
const START_LEVEL_OPTIONS = [1, 2, 3, 4];
const ANSWER_OPTIONS = Array.from({ length: 30 }, (_, index) => index + 1);
const ACTION_BUTTON_CLASS =
  "relative z-50 w-full min-h-[56px] cursor-pointer select-none touch-manipulation pointer-events-auto rounded-2xl border border-red-900/30 bg-[var(--brand)] px-5 py-4 text-base font-bold text-white shadow-md shadow-red-200 transition active:scale-[0.98] hover:bg-[var(--brand-strong)] disabled:cursor-not-allowed disabled:opacity-60";
const EXPECTED_RESULT_EXERCISE_TYPE = "letter-number-counting-focus";

function isValidStartLevel(value: number | null): boolean {
  return value !== null && START_LEVEL_OPTIONS.includes(value);
}

const TOUCH_STYLE: CSSProperties = {
  touchAction: "manipulation",
  WebkitTapHighlightColor: "transparent",
};

function getModeLabel(mode: CountingMode): string {
  if (mode === "letters") return "Harf";
  if (mode === "numbers") return "Rakam";
  return "Harf + Rakam";
}

function getFeedbackClass(tone: FeedbackTone): string {
  if (tone === "ok") return `border-green-200 bg-green-50 text-green-800 ${styles.feedbackOk}`;
  if (tone === "info") return `border-blue-200 bg-blue-50 text-blue-800 ${styles.feedbackInfo}`;
  return `border-red-200 bg-red-50 text-red-800 ${styles.feedbackBad}`;
}

export function LetterNumberCountingFocusClient({
  educationProgramLaunch,
}: {
  educationProgramLaunch?: EducationProgramExerciseLaunchProps;
} = {}) {
  const router = useRouter();
  const { theme } = useIdilTheme();
  const isLight = theme === "light";
  const themeRootClassName = [styles.themeRoot, isLight ? styles.lightTheme : styles.darkTheme].join(" ");
  const timerRef = useRef<number | null>(null);
  const feedbackRef = useRef<number | null>(null);
  const hasSavedResultRef = useRef(false);
  const totalCorrectRef = useRef(0);
  const totalWrongRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const saveCompletedRef = useRef(false);
  const pendingResultRef = useRef<SecureExerciseResultInput | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const isEducationProgramMode = Boolean(educationProgramLaunch);
  const initialStartLevel = isValidStartLevel(educationProgramLaunch?.initialLevel ?? null)
    ? (educationProgramLaunch!.initialLevel as number)
    : 1;

  const [phase, setPhase] = useState<ExercisePhase>("setup");
  useEducationProgramExerciseRunning(Boolean(educationProgramLaunch) && phase === "running");
  const [mode, setMode] = useState<CountingMode>(() =>
    pickEducationProgramSettingOption(educationProgramLaunch?.settings, "mode", MODE_OPTIONS, "letters"),
  );
  const [difficulty, setDifficulty] = useState<CountingDifficulty>(() =>
    pickEducationProgramSettingOption(educationProgramLaunch?.settings, "difficulty", DIFFICULTY_OPTIONS, "normal"),
  );
  const [startLevel, setStartLevel] = useState(initialStartLevel);
  const [level, setLevel] = useState(initialStartLevel);
  const [speedSeconds, setSpeedSeconds] = useState(() =>
    pickEducationProgramSettingOption(educationProgramLaunch?.settings, "speedSeconds", SPEED_OPTIONS, 8),
  );
  const [remainingSeconds, setRemainingSeconds] = useState(8);
  const [round, setRound] = useState<CountingRound | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [totalCorrect, setTotalCorrect] = useState(0);
  const [totalWrong, setTotalWrong] = useState(0);
  const [unansweredCount, setUnansweredCount] = useState(0);
  const [totalRounds, setTotalRounds] = useState(0);
  const [levelUpCount, setLevelUpCount] = useState(0);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [result, setResult] = useState<CountingResult | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [saveMessage, setSaveMessage] = useState("");

  const net = calculateNet(totalCorrect, totalWrong);
  const safeSpeedSeconds = getRoundDurationBySpeed(speedSeconds);

  // Odev modunda ogretmenin belirledigi sure, Egitim Programi modunda gorev
  // snapshot'inin durationSeconds degeri, serbest calismada sinirsizdir
  // (mevcut davranis: yalniz Bitir/Sifirla ile durur).
  const totalDurationSeconds = useAssignedDurationSeconds(
    educationProgramLaunch?.durationSeconds ?? Number.POSITIVE_INFINITY,
  );
  const isAssignmentMode = useIsAssignmentMode();
  const educationProgramTaskId =
    isEducationProgramMode && !isAssignmentMode ? educationProgramLaunch?.taskId : undefined;
  const {
    completionStatus,
    completeTaskAfterResultSave,
    retryTaskCompletion,
  } = useEducationProgramTaskCompletion(educationProgramTaskId, EXPECTED_RESULT_EXERCISE_TYPE);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearFeedbackTimer = useCallback(() => {
    if (feedbackRef.current !== null) {
      window.clearTimeout(feedbackRef.current);
      feedbackRef.current = null;
    }
  }, []);

  const createRound = useCallback((nextLevel = level) => {
    setRound(generateCountingRound({ level: nextLevel, difficulty, mode }));
    setRemainingSeconds(safeSpeedSeconds);
  }, [difficulty, level, mode, safeSpeedSeconds]);

  const resetToReady = useCallback((nextStartLevel = startLevel) => {
    clearTimer();
    clearFeedbackTimer();
    hasSavedResultRef.current = false;
    saveInFlightRef.current = false;
    saveCompletedRef.current = false;
    pendingResultRef.current = null;
    setSaveStatus("idle");
    setSaveMessage("");
    startedAtRef.current = null;
    setLevel(nextStartLevel);
    setCorrectCount(0);
    setWrongCount(0);
    totalCorrectRef.current = 0;
    totalWrongRef.current = 0;
    setTotalCorrect(0);
    setTotalWrong(0);
    setUnansweredCount(0);
    setTotalRounds(0);
    setLevelUpCount(0);
    setFeedback(null);
    setResult(null);
    setRound(null);
    setRemainingSeconds(safeSpeedSeconds);
    setPhase("ready");
  }, [clearFeedbackTimer, clearTimer, safeSpeedSeconds, startLevel]);

  const handleIntroStart = () => { resetToReady(); };

  const startRound = useCallback((nextLevel = level) => {
    clearTimer();
    clearFeedbackTimer();
    createRound(nextLevel);
    setFeedback(null);
    setPhase("running");
  }, [clearFeedbackTimer, clearTimer, createRound, level]);

  const handleStart = () => {
    hasSavedResultRef.current = false;
    startedAtRef.current = Date.now();
    setCorrectCount(0);
    setWrongCount(0);
    totalCorrectRef.current = 0;
    totalWrongRef.current = 0;
    setTotalCorrect(0);
    setTotalWrong(0);
    setUnansweredCount(0);
    setTotalRounds(0);
    setLevelUpCount(0);
    setLevel(startLevel);
    setResult(null);
    startRound(startLevel);
  };

  const continueAfterFeedback = useCallback((nextCorrect: number, nextWrong: number, nextLevel: number) => {
    const nextNet = calculateNet(nextCorrect, nextWrong);
    if (shouldLevelUp(nextNet)) {
      const upgradedLevel = getNextLevel(nextLevel);
      const atMaxLevel = nextLevel >= 4;
      setCorrectCount(0);
      setWrongCount(0);
      setLevel(upgradedLevel);
      setLevelUpCount((prev) => prev + (atMaxLevel ? 0 : 1));
      setFeedback({
        tone: "info",
        message: atMaxLevel
          ? "Tebrikler! En yuksek seviyede devam ediyorsun."
          : "Tebrikler! Seviye " + upgradedLevel + "'ye gectin.",
      });
      feedbackRef.current = window.setTimeout(() => { startRound(upgradedLevel); }, 900);
      return;
    }
    startRound(nextLevel);
  }, [startRound]);

  const submitAnswer = useCallback((answer: number | null, reason: "answer" | "timeout") => {
    if (!round || phase !== "running") return;
    clearTimer();
    clearFeedbackTimer();
    setPhase("feedback");
    setTotalRounds((prev) => prev + 1);
    const isCorrect = answer === round.targetCount;
    const nextCorrect = correctCount + (isCorrect ? 1 : 0);
    const nextWrong = wrongCount + (isCorrect ? 0 : 1);
    const nextTotals = getNextCountingTotals(totalCorrectRef.current, totalWrongRef.current, isCorrect);
    totalCorrectRef.current = nextTotals.correct;
    totalWrongRef.current = nextTotals.wrong;
    setTotalCorrect(nextTotals.correct);
    setTotalWrong(nextTotals.wrong);
    if (isCorrect) {
      setCorrectCount(nextCorrect);
      setFeedback({ tone: "ok", message: "Dogru!" });
    } else {
      setWrongCount(nextWrong);
      if (reason === "timeout") {
        setUnansweredCount((prev) => prev + 1);
        setFeedback({ tone: "bad", message: "Sure doldu. Dogru cevap: " + round.targetCount });
      } else {
        setFeedback({ tone: "bad", message: "Yanlis. Dogru cevap: " + round.targetCount });
      }
    }
    feedbackRef.current = window.setTimeout(() => { continueAfterFeedback(nextCorrect, nextWrong, level); }, 850);
  }, [clearFeedbackTimer, clearTimer, continueAfterFeedback, correctCount, level, phase, round, wrongCount]);

  // --- Klavye destegi: sayi tuslari (1-9, 0) ve Numpad ---
  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (phase !== "running" || !round) return;
      let pressedNumber: number | null = null;
      if (event.key >= "1" && event.key <= "9") {
        pressedNumber = Number(event.key);
      } else if (event.key === "0") {
        pressedNumber = 10;
      }
      if (pressedNumber === null || pressedNumber < 1 || pressedNumber > Math.max(...ANSWER_OPTIONS)) return;
      event.preventDefault();
      submitAnswer(pressedNumber, "answer");
    },
    [phase, round, submitAnswer],
  );

  useEffect(() => {
    if (phase !== "running") return;
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown, phase]);

  useEffect(() => {
    return () => { clearTimer(); clearFeedbackTimer(); };
  }, [clearFeedbackTimer, clearTimer]);

  const handlePause = () => {
    if (phase !== "running") return;
    clearTimer();
    setPhase("paused");
  };

  const handleResume = () => {
    if (phase !== "paused") return;
    setPhase("running");
  };

  const persistResult = useCallback(
    async (payload: SecureExerciseResultInput) => {
      if (saveInFlightRef.current || saveCompletedRef.current) return;
      saveInFlightRef.current = true;
      setSaveStatus("saving");
      setSaveMessage("Sonuç kaydediliyor...");
      try {
        const saved = await saveExerciseResultSecure(payload);
        saveCompletedRef.current = true;
        setSaveStatus("success");
        setSaveMessage(saved.assignmentCompletionStatus === "failed"
          ? "Sonuç kaydedildi ancak görev tamamlanamadı."
          : "Sonuç başarıyla kaydedildi.");
        await completeTaskAfterResultSave();
      } catch {
        setSaveStatus("error");
        setSaveMessage("Sonuç kaydedilemedi. Lütfen tekrar deneyin.");
      } finally {
        saveInFlightRef.current = false;
      }
    },
    [completeTaskAfterResultSave],
  );

  const finishExercise = useCallback(() => {
    if (hasSavedResultRef.current) return;
    hasSavedResultRef.current = true;
    clearTimer();
    clearFeedbackTimer();
    const finalCorrect = totalCorrectRef.current;
    const finalWrong = totalWrongRef.current;
    const finalNet = calculateNet(finalCorrect, finalWrong);
    const answered = finalCorrect + finalWrong;
    const score = Math.max(0, finalCorrect * 10 - finalWrong * 5);
    const successRate = answered === 0 ? 0 : Math.round((finalCorrect / answered) * 100);
    const durationSeconds = Math.max(1, startedAtRef.current ? Math.round((Date.now() - startedAtRef.current) / 1000) : 1);
    const payload = {
      exerciseType: "letter-number-counting-focus",
      exerciseTitle: "Harf / Rakam Sayma Odak Calismasi",
      durationSeconds,
      correctCount: finalCorrect,
      wrongCount: finalWrong,
      score,
      successRate,
      details: {
        mode, startLevel, reachedLevel: level, difficulty,
        speedSeconds: safeSpeedSeconds, totalRounds,
        correctCount: finalCorrect, wrongCount: finalWrong,
        net: finalNet, unansweredCount, levelUpCount,
        scoreRule: "correctCount * 10 - wrongCount * 5", maxLevel: 4,
      },
    } satisfies SecureExerciseResultInput;
    pendingResultRef.current = payload;
    setResult({
      correctCount: finalCorrect, wrongCount: finalWrong,
      unansweredCount, totalRounds, net: finalNet,
      score, successRate, reachedLevel: level, levelUpCount,
    });
    setPhase("completed");
    void persistResult(payload);
  }, [
    clearFeedbackTimer,
    clearTimer,
    difficulty,
    level,
    levelUpCount,
    mode,
    persistResult,
    safeSpeedSeconds,
    startLevel,
    totalRounds,
    unansweredCount,
  ]);

  // Tur bazli cevap suresini sayan mevcut interval'in AYNISI - ikinci bir
  // zamanlayici kurulmaz. Egitim Programi/odev gorev suresi
  // (totalDurationSeconds, sinirsizsa serbest calisma) dolunca mevcut guvenli
  // finishExercise akisini tetikler; dolmadiysa tur suresi eskisi gibi geri
  // sayar.
  useEffect(() => {
    if (phase !== "running") { clearTimer(); return; }
    timerRef.current = window.setInterval(() => {
      if (Number.isFinite(totalDurationSeconds) && startedAtRef.current !== null) {
        const elapsedTotalSeconds = Math.floor((Date.now() - startedAtRef.current) / 1000);
        if (elapsedTotalSeconds >= totalDurationSeconds) {
          window.setTimeout(() => finishExercise(), 0);
          return;
        }
      }
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.setTimeout(() => submitAnswer(null, "timeout"), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearTimer();
  }, [clearTimer, finishExercise, phase, submitAnswer, totalDurationSeconds]);

  const handleSettingChange = (callback: () => void) => {
    callback();
    resetToReady();
  };

  const stats = [
    { label: "Dogru", value: totalCorrect, tone: "ok" as const },
    { label: "Yanlis", value: totalWrong, tone: "bad" as const },
    { label: "Net", value: net, tone: "brand" as const },
    { label: "Seviye", value: level },
    { label: "Zorluk", value: difficulty === "normal" ? "Normal" : "Zor" },
    { label: "Sure", value: safeSpeedSeconds + " sn" },
  ];

  const footerControls = (
    <div className="flex flex-wrap items-end gap-1.5">
      <label className="flex shrink-0 flex-col gap-0.5">
        <span className={`text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 ${styles.settingsLabel}`}>Mod</span>
        <select value={mode} onChange={(e) => handleSettingChange(() => setMode(e.target.value as CountingMode))} disabled={isEducationProgramMode} className={`min-h-11 rounded-xl border border-slate-300 bg-white px-2 text-xs ${styles.selectOverride}`}>
          <option value="letters">Harf</option>
          <option value="numbers">Rakam</option>
          <option value="mixed">Harf+Rakam</option>
        </select>
      </label>
      <label className="flex shrink-0 flex-col gap-0.5">
        <span className={`text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 ${styles.settingsLabel}`}>Seviye</span>
        <select value={startLevel} onChange={(e) => { setStartLevel(Number(e.target.value)); resetToReady(Number(e.target.value)); }} disabled={isEducationProgramMode} className={`min-h-11 rounded-xl border border-slate-300 bg-white px-2 text-xs ${styles.selectOverride}`}>
          {[1, 2, 3, 4].map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
      </label>
      <label className="flex shrink-0 flex-col gap-0.5">
        <span className={`text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 ${styles.settingsLabel}`}>Zorluk</span>
        <select value={difficulty} onChange={(e) => handleSettingChange(() => setDifficulty(e.target.value as CountingDifficulty))} disabled={isEducationProgramMode} className={`min-h-11 rounded-xl border border-slate-300 bg-white px-2 text-xs ${styles.selectOverride}`}>
          <option value="normal">Normal</option>
          <option value="hard">Zor</option>
        </select>
      </label>
      <label className="flex shrink-0 flex-col gap-0.5">
        <span className={`text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 ${styles.settingsLabel}`}>Hız</span>
        <select value={speedSeconds} onChange={(e) => handleSettingChange(() => { const v = Number(e.target.value); setSpeedSeconds(v); setRemainingSeconds(v); })} disabled={isEducationProgramMode} className={`min-h-11 rounded-xl border border-slate-300 bg-white px-2 text-xs ${styles.selectOverride}`}>
          {SPEED_OPTIONS.map((v) => <option key={v} value={v}>{v}s</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-1.5">
        {phase === "ready" ? (
          <button type="button" className={`min-h-11 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white ${styles.startButtonOverride}`} style={FULLSCREEN_TOUCH_STYLE} onClick={handleStart}>Başlat</button>
        ) : (
          <>
            {phase === "paused" ? (
              <button type="button" className={`min-h-11 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white ${styles.startButtonOverride}`} style={FULLSCREEN_TOUCH_STYLE} onClick={handleResume}>Devam</button>
            ) : (
              <button type="button" className={`min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold ${styles.secondaryButtonOverride}`} style={FULLSCREEN_TOUCH_STYLE} onClick={handlePause} disabled={phase !== "running"}>Duraklat</button>
            )}
            <button type="button" className={`min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold ${styles.secondaryButtonOverride}`} style={FULLSCREEN_TOUCH_STYLE} onClick={() => resetToReady()}>Sifirla</button>
            <button type="button" className={`min-h-11 rounded-xl bg-red-600 px-3 text-xs font-bold text-white ${styles.finishButtonOverride}`} style={FULLSCREEN_TOUCH_STYLE} onClick={finishExercise}>Bitir</button>
          </>
        )}
      </div>
    </div>
  );

  if (phase === "setup") {
    return (
      <div className={themeRootClassName}>
        <FullscreenExerciseIntro
          title="Harf / Rakam Sayma Odak Calismasi"
          description="Ekrandaki daginik harf veya rakamlar arasindan hedef karakterin kac tane oldugunu hizlica say."
          buttonLabel="Eğitime Başla"
          onStart={handleIntroStart}
        />
      </div>
    );
  }

  if (phase === "ready") {
    return (
      <div className={themeRootClassName}>
      <FullscreenExerciseShell
        title="Harf / Rakam Sayma Odak Calismasi"
        subtitle="Hazırlık modu"
        stats={stats}
        stageClassName="fx-slide-up flex min-h-[320px] w-full flex-col items-center justify-center rounded-3xl border border-white/80 bg-white/92 px-4 py-5 text-center shadow-[0_14px_42px_rgba(185,28,28,0.1)] backdrop-blur md:min-h-[380px]"
        footer={footerControls}
        settings={footerControls}
      >
        <p className={`text-[11px] font-semibold uppercase tracking-[0.22em] text-red-700 ${styles.introEyebrow}`}>Hazırlık</p>
        <h2 className={`mt-2 text-2xl font-black tracking-tight text-slate-950 md:text-4xl ${styles.introTitle}`}>Ayarlarını seç, hazır olduğunda başlat.</h2>
        <p className={`mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-500 ${styles.introBody}`}>
          Modu, seviyeyi, zorluğu ve cevap süresini belirle. Başlat dediğinde her turda hedef karakteri sayacaksın.
        </p>
      </FullscreenExerciseShell>
      </div>
    );
  }

  if (phase === "completed" && result) {
    return (
      <div className={themeRootClassName}>
      <section className={`idil-card mx-auto w-full max-w-5xl p-4 md:p-6 ${styles.resultCardOverride}`}>
        <h2 className={`text-2xl font-bold ${styles.resultTitle}`}>Harf / Rakam Sayma Odak Sonucu</h2>
        <p className={`mt-1 text-sm text-[var(--muted)] ${styles.resultMuted}`}>{saveStatus === "success" ? "Çalışma sonucu kaydedildi." : saveMessage}</p>
        {saveStatus !== "idle" ? <div className={`mt-3 rounded-xl border px-3 py-2 text-sm font-semibold ${saveStatus === "error" || saveMessage.includes("görev") ? `border-red-200 bg-red-50 text-red-800 ${styles.noticeError}` : `border-blue-200 bg-blue-50 text-blue-800 ${styles.noticeInfo}`}`}><p>{saveMessage}</p>{saveStatus === "error" ? <button type="button" className={`mt-2 min-h-11 rounded-xl bg-red-700 px-4 text-white ${styles.retryButtonOverride}`} onClick={() => pendingResultRef.current && void persistResult(pendingResultRef.current)}>Yeniden Dene</button> : null}</div> : null}
        {completionStatus.state !== "idle" ? (
          <div className={`mt-3 rounded-xl border px-3 py-2 text-sm font-semibold ${completionStatus.state === "error" ? `border-red-200 bg-red-50 text-red-800 ${styles.noticeError}` : `border-blue-200 bg-blue-50 text-blue-800 ${styles.noticeInfo}`}`}>
            <p>{completionStatus.message}</p>
            {completionStatus.state === "error" && completionStatus.canRetry ? (
              <button type="button" className={`mt-2 min-h-11 rounded-xl bg-red-700 px-4 text-white ${styles.retryButtonOverride}`} onClick={() => void retryTaskCompletion()}>
                Program ilerlemesini yeniden dene
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          <article className={`rounded-2xl border border-red-100 bg-red-50 p-4 text-center ${styles.resultStatTile}`}>
            <p className={`text-xs uppercase tracking-[0.1em] text-slate-500 ${styles.resultStatLabel}`}>Puan</p>
            <p className="mt-2 text-3xl font-extrabold text-[var(--brand)]">{result.score}</p>
          </article>
          <article className={`rounded-2xl border border-red-100 bg-red-50 p-4 text-center ${styles.resultStatTile}`}>
            <p className={`text-xs uppercase tracking-[0.1em] text-slate-500 ${styles.resultStatLabel}`}>Başarı</p>
            <p className={`mt-2 text-3xl font-extrabold text-slate-900 ${styles.resultStatValue}`}>{result.successRate}%</p>
          </article>
          <article className={`rounded-2xl border border-red-100 bg-red-50 p-4 text-center ${styles.resultStatTile}`}>
            <p className={`text-xs uppercase tracking-[0.1em] text-slate-500 ${styles.resultStatLabel}`}>Net</p>
            <p className={`mt-2 text-3xl font-extrabold text-slate-900 ${styles.resultStatValue}`}>{result.net}</p>
          </article>
          <article className={`rounded-2xl border border-red-100 bg-red-50 p-4 text-center ${styles.resultStatTile}`}>
            <p className={`text-xs uppercase tracking-[0.1em] text-slate-500 ${styles.resultStatLabel}`}>Seviye</p>
            <p className={`mt-2 text-3xl font-extrabold text-slate-900 ${styles.resultStatValue}`}>{result.reachedLevel}</p>
          </article>
        </div>
        <div className={`mt-6 rounded-2xl border border-red-100 bg-white p-4 text-sm font-semibold ${styles.resultDetailCard}`}>
          <p>Mod: <span className="text-slate-900">{getModeLabel(mode)}</span></p>
          <p className="mt-1">Toplam Tur: <span className="text-slate-900">{result.totalRounds}</span></p>
          <p className="mt-1">Doğru: <span className="text-[var(--ok)]">{result.correctCount}</span></p>
          <p className="mt-1">Yanlış: <span className="text-[var(--bad)]">{result.wrongCount}</span></p>
          <p className="mt-1">Cevapsiz: <span className="text-slate-900">{result.unansweredCount}</span></p>
          <p className="mt-1">Seviye Atlama: <span className="text-slate-900">{result.levelUpCount}</span></p>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <button type="button" disabled={saveStatus !== "success"} className={ACTION_BUTTON_CLASS} style={TOUCH_STYLE} onClick={() => resetToReady()}>
            Yeniden Baslat
          </button>
          <button
            type="button"
            className={ACTION_BUTTON_CLASS}
            disabled={saveStatus !== "success"}
            style={TOUCH_STYLE}
            onClick={() => router.push("/sonuc?exerciseType=letter-number-counting-focus&correct=" + result.correctCount + "&wrong=" + result.wrongCount + "&successRate=" + result.successRate + "&score=" + result.score)}
          >
            Ortak Sonuc Ekrani
          </button>
          <div className="flex justify-end sm:col-span-3 [&>nav>button]:min-h-11">
            <ExerciseNavigationControls />
          </div>
        </div>
      </section>
      </div>
    );
  }

  return (
    <div className={themeRootClassName}>
    <FullscreenExerciseShell
      title="Harf / Rakam Sayma Odak Calismasi"
      subtitle={round ? ("Kac tane " + round.target + " var?") : "Sayma turu"}
      stats={[...stats, { label: "Tur Süresi", value: remainingSeconds + " sn", tone: remainingSeconds <= 3 ? "bad" as const : "brand" as const }]}
      footer={footerControls}
      settings={footerControls}
    >
      <div className="flex h-full min-h-0 w-full flex-col overflow-hidden gap-1.5">
        <div className={`shrink-0 flex items-center justify-between gap-2 rounded-xl border border-red-100 bg-red-50 px-2.5 py-1.5 text-left ${styles.targetBanner}`}>
          <div>
            <p className={`text-[10px] font-black uppercase tracking-[0.14em] text-red-700 ${styles.targetLabel}`}>Hedef</p>
            <p className={`text-sm font-black text-slate-950 md:text-base ${styles.targetTitle}`}>Kac tane <span className={`text-red-700 ${styles.targetValue}`}>{round?.target ?? "?"}</span> var?</p>
          </div>
          <div className={`rounded-xl border border-white/80 bg-white px-2 py-1 text-center shadow-sm ${styles.timerChip}`}>
            <p className={`text-[10px] font-bold text-slate-500 ${styles.timerLabel}`}>Tur Süresi</p>
            <p className={`text-base font-black text-red-700 md:text-lg ${styles.timerValue}`}>{remainingSeconds}</p>
          </div>
        </div>
        <div className={`relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-red-100 bg-[linear-gradient(180deg,#ffffff_0%,#fff7f7_100%)] shadow-inner ${styles.charDisplayArea} ${phase === "paused" ? "blur-sm" : ""}`}>
          {round?.characters.map((ch) => (
            <span
              key={ch.id}
              className={`fx-fade-in absolute inline-flex h-8 min-w-8 select-none items-center justify-center rounded-xl border border-red-100 bg-white/92 px-1.5 font-black text-slate-950 shadow-[0_4px_12px_rgba(15,23,42,0.08)] ${styles.charChip}`}
              style={{
                left: ch.x + "%",
                top: ch.y + "%",
                transform: "translate(-50%, -50%) rotate(" + ch.rotation + "deg)",
                fontSize: ch.size + "px",
              }}
            >
              {ch.value}
            </span>
          ))}
          {phase === "paused" ? (
            <div className={`absolute inset-0 flex items-center justify-center rounded-2xl bg-white/60 backdrop-blur-[2px] ${styles.pausedOverlay}`}>
              <p className={`rounded-xl border border-red-100 bg-white px-4 py-2 text-xs font-bold text-red-700 shadow-sm ${styles.pausedText}`}>
                Duraklatildi. Devam et ile kaldigin yerden devam eder.
              </p>
            </div>
          ) : null}
        </div>
        {feedback ? (
          <div className={"shrink-0 rounded-xl border px-2.5 py-1.5 text-xs font-bold " + getFeedbackClass(feedback.tone)}>
            {feedback.message}
          </div>
        ) : null}
        <div className="shrink-0 grid grid-cols-10 gap-1">
          {ANSWER_OPTIONS.map((ans) => (
            <button
              key={ans}
              type="button"
              onClick={() => submitAnswer(ans, "answer")}
              disabled={phase !== "running"}
              className={`min-h-8 rounded-lg border border-red-100 bg-white px-0.5 text-xs font-bold text-slate-900 shadow-sm transition hover:bg-red-50 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 ${styles.answerButton}`}
              style={FULLSCREEN_TOUCH_STYLE}
            >
              {ans}
            </button>
          ))}
        </div>
      </div>
    </FullscreenExerciseShell>
    </div>
  );
}
