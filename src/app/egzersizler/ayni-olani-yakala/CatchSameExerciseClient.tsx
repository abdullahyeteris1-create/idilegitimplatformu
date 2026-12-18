"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FixedExerciseStage, FixedExerciseStat } from "@/components/exercises/FixedExerciseStage";
import { useEducationProgramExerciseRunning } from "@/components/education-programs/EducationProgramExerciseChrome";
import { saveExerciseResultSecure, type SecureExerciseResultInput } from "@/lib/results/secureResultStorage";
import { useAssignmentTask } from "@/components/assignments/AssignmentTaskProvider";
import { useIdilTheme } from "@/components/theme/IdilThemeProvider";
import type { EducationProgramExerciseLaunchProps } from "@/lib/education-programs/exerciseLaunchProps";
import { pickEducationProgramSettingOption } from "@/lib/education-programs/exerciseSettingsSchemas";
import { useEducationProgramTaskCompletion } from "@/lib/education-programs/useEducationProgramTaskCompletion";
import styles from "@/components/exercises/catch-same-theme.module.css";

type GameMode = "word" | "letter" | "symbol" | "number";
type GameStatus = "ready" | "running" | "paused" | "finished";
type SpeedOption = 1500 | 1000 | 750 | 500;
type DurationOption = 30 | 60 | 90;
type SaveStatus = "idle" | "saving" | "success" | "error";

const WORDS = ["KITAP", "KALEM", "OKUL", "MASA", "ARABA", "DENIZ", "BULUT", "CICEK", "SINIF", "HAYAL", "KURAL", "CEVAP", "DERS", "OYUN", "KEDI", "KAPI"];
const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "R", "S", "T", "U", "V", "Y", "Z"];
const SYMBOLS = ["★", "☆", "●", "○", "■", "□", "▲", "△", "◆", "◇", "♥", "♣", "♠"];
const NUMBERS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

const MODE_OPTIONS: GameMode[] = ["word", "letter", "symbol", "number"];
const SPEED_OPTIONS: SpeedOption[] = [1500, 1000, 750, 500];
const DURATION_OPTIONS: DurationOption[] = [30, 60, 90];
const EXPECTED_RESULT_EXERCISE_TYPE = "catch-same";

function getRandomItem(items: string[]) {
  return items[Math.floor(Math.random() * items.length)];
}

function getPoolByMode(mode: GameMode) {
  if (mode === "word") return WORDS;
  if (mode === "letter") return LETTERS;
  if (mode === "symbol") return SYMBOLS;
  return NUMBERS;
}

function formatSpeed(speed: SpeedOption) {
  if (speed === 1500) return "1.5 sn";
  if (speed === 1000) return "1 sn";
  if (speed === 750) return "0.75 sn";
  return "0.5 sn";
}

export function CatchSameExerciseClient({
  educationProgramLaunch,
}: {
  educationProgramLaunch?: EducationProgramExerciseLaunchProps;
} = {}) {
  const router = useRouter();
  const { theme } = useIdilTheme();
  const isLight = theme === "light";
  const themeRootClassName = [
    styles.themeRoot,
    isLight ? styles.lightTheme : styles.darkTheme,
  ].join(" ");
  const [mode, setMode] = useState<GameMode>(() =>
    pickEducationProgramSettingOption(educationProgramLaunch?.settings, "mode", MODE_OPTIONS, "word"),
  );
  const [speed, setSpeed] = useState<SpeedOption>(() =>
    pickEducationProgramSettingOption(educationProgramLaunch?.settings, "speed", SPEED_OPTIONS, 1000),
  );
  const [selectedDuration, setSelectedDuration] = useState<DurationOption>(60);
  const [status, setStatus] = useState<GameStatus>("ready");
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const assignmentTask = useAssignmentTask();
  const isAssignmentMode = assignmentTask !== null;
  const isEducationProgramMode = Boolean(educationProgramLaunch);
  useEducationProgramExerciseRunning(isEducationProgramMode && status === "running");
  const educationProgramTaskId =
    isEducationProgramMode && !isAssignmentMode
      ? educationProgramLaunch?.taskId
      : undefined;
  const {
    completionStatus,
    completeTaskAfterResultSave,
    retryTaskCompletion,
  } = useEducationProgramTaskCompletion(
    educationProgramTaskId,
    EXPECTED_RESULT_EXERCISE_TYPE,
  );
  /**
   * Odev modunda sureyi ogretmen belirler, Egitim Programi modunda sureyi
   * gorev snapshot'i belirler, serbest calismada asagidaki secici. State'e
   * KOPYALANMAZ, her render'da turetilir - boylece ayarlar sayfa acildiktan
   * sonra (asenkron) gelse bile ek bir senkronizasyona gerek kalmaz.
   */
  const effectiveDuration =
    assignmentTask && assignmentTask.durationSeconds > 0
      ? assignmentTask.durationSeconds
      : (educationProgramLaunch?.durationSeconds ?? selectedDuration);

  const [currentItem, setCurrentItem] = useState("Hazir");
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [missed, setMissed] = useState(0);
  const [roundCount, setRoundCount] = useState(0);
  const [feedback, setFeedback] = useState("Başlat düğmesine bas ve ekrandaki ögeleri takip et.");
  const [itemVersion, setItemVersion] = useState(0);
  const [isChanging, setIsChanging] = useState(false);

  const clickedThisRoundRef = useRef(false);
  const previousItemRef = useRef<string | null>(null);
  const currentItemRef = useRef<string>("Hazir");
  const statusRef = useRef<GameStatus>("ready");
  const hasSavedResultRef = useRef(false);
  const saveInFlightRef = useRef(false);
  const saveCompletedRef = useRef(false);
  const pendingResultRef = useRef<SecureExerciseResultInput | null>(null);

  const itemIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const transitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");

  const score = useMemo(() => {
    return correct * 10 - wrong * 5 - missed * 3;
  }, [correct, wrong, missed]);

  const totalActions = correct + wrong + missed;

  const successRate = useMemo(() => {
    if (totalActions === 0) return 0;
    return Math.round((correct / totalActions) * 100);
  }, [correct, totalActions]);

  async function persistResult(payload: SecureExerciseResultInput) {
    if (saveInFlightRef.current || saveCompletedRef.current) return;
    saveInFlightRef.current = true;
    setSaveStatus("saving");
    setFeedback("Sonuç kaydediliyor...");
    try {
      const saved = await saveExerciseResultSecure(payload);
      saveCompletedRef.current = true;
      setSaveStatus("success");
      setFeedback(saved.assignmentCompletionStatus === "failed"
        ? "Sonuç kaydedildi ancak görev tamamlanamadı."
        : "Sonuç başarıyla kaydedildi.");
      await completeTaskAfterResultSave();
    } catch {
      setSaveStatus("error");
      setFeedback("Sonuç kaydedilemedi. Lütfen tekrar deneyin.");
    } finally {
      saveInFlightRef.current = false;
    }
  }

  function saveResult(reason: "finished" | "manual") {
    if (hasSavedResultRef.current) {
      return;
    }

    hasSavedResultRef.current = true;
    const durationSeconds = Math.max(1, effectiveDuration - timeLeft);

    const payload = {
      exerciseType: "catch-same",
      exerciseTitle: "Ayni Olani Yakala",
      durationSeconds,
      correctCount: correct,
      wrongCount: wrong + missed,
      score,
      successRate,
      details: {
        category: "Kelime Oyunlari",
        reason,
        mode,
        speed,
        selectedDuration: effectiveDuration,
        wrong,
        missed,
        roundCount,
      },
    } satisfies SecureExerciseResultInput;
    pendingResultRef.current = payload;
    void persistResult(payload);
  }

  function clearIntervals() {
    if (itemIntervalRef.current) {
      clearInterval(itemIntervalRef.current);
      itemIntervalRef.current = null;
    }

    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    if (transitionTimeoutRef.current) {
      clearTimeout(transitionTimeoutRef.current);
      transitionTimeoutRef.current = null;
    }

    if (startTimeoutRef.current) {
      clearTimeout(startTimeoutRef.current);
      startTimeoutRef.current = null;
    }
  }

  function makeNextItem() {
    const oldPrevious = previousItemRef.current;
    const oldCurrent = currentItemRef.current;

    if (statusRef.current === "running" && oldPrevious !== null && oldCurrent === oldPrevious && !clickedThisRoundRef.current) {
      setMissed((value) => value + 1);
      setFeedback("Tekrari kacirdin.");
    }

    const pool = getPoolByMode(mode);
    let nextItem = getRandomItem(pool);
    const shouldRepeat = Math.random() < 0.28;

    if (shouldRepeat && oldCurrent && oldCurrent !== "Hazir") {
      nextItem = oldCurrent;
    } else {
      let safety = 0;

      while (nextItem === oldCurrent && pool.length > 1 && safety < 10) {
        nextItem = getRandomItem(pool);
        safety += 1;
      }
    }

        setIsChanging(true);

    transitionTimeoutRef.current = setTimeout(() => {
      if (statusRef.current !== "running") return;

      previousItemRef.current = oldCurrent === "Hazir" ? null : oldCurrent;
      currentItemRef.current = nextItem;
      clickedThisRoundRef.current = false;
      setCurrentItem(nextItem);
      setRoundCount((value) => value + 1);
      setItemVersion((value) => value + 1);
      setIsChanging(false);
    }, 140);
  }

  function startIntervals() {
    clearIntervals();

    itemIntervalRef.current = setInterval(() => {
      makeNextItem();
    }, speed);

    timerIntervalRef.current = setInterval(() => {
      setTimeLeft((value) => {
        if (value <= 1) {
          clearIntervals();
          statusRef.current = "finished";
          setStatus("finished");
          setIsChanging(false);
          setFeedback("Süre bitti. Sonuçlarını inceleyebilirsin.");
          saveResult("finished");
          return 0;
        }

        return value - 1;
      });
    }, 1000);
  }

  function resetGame(nextStatus: GameStatus = "ready") {
    clearIntervals();
    hasSavedResultRef.current = false;
    saveInFlightRef.current = false;
    saveCompletedRef.current = false;
    pendingResultRef.current = null;
    setSaveStatus("idle");

    statusRef.current = nextStatus;
    setStatus(nextStatus);
    setTimeLeft(effectiveDuration);
    setCurrentItem("Hazir");
    setCorrect(0);
    setWrong(0);
    setMissed(0);
    setRoundCount(0);
    setFeedback("Başlat düğmesine bas ve ekrandaki ögeleri takip et.");
    setItemVersion(0);
    setIsChanging(false);

    clickedThisRoundRef.current = false;
    previousItemRef.current = null;
    currentItemRef.current = "Hazir";
  }

  function startGame() {
    resetGame("running");

    statusRef.current = "running";
    setStatus("running");
    setFeedback("Aynı öge arka arkaya gelirse büyük karta tıkla.");

    startTimeoutRef.current = setTimeout(() => {
      if (statusRef.current !== "running") return;

      makeNextItem();
      startIntervals();
    }, 250);
  }

  function pauseGame() {
    if (status !== "running") return;

    clearIntervals();
    statusRef.current = "paused";
    setStatus("paused");
    setIsChanging(false);
    setFeedback("Oyun duraklatıldı. Devam etmek için Devam Et düğmesine bas.");
  }

  function resumeGame() {
    if (status !== "paused") return;

    statusRef.current = "running";
    setStatus("running");
    setFeedback("Oyun devam ediyor. Aynı öge gelirse tıkla.");
    startIntervals();
  }

  function newGame() {
    resetGame("ready");
  }

  function finishExercise() {
    if (status !== "running" && status !== "paused") {
      return;
    }

    clearIntervals();
    statusRef.current = "finished";
    setStatus("finished");
    setIsChanging(false);
    setFeedback("Egzersiz sonlandırıldı. Sonuç kaydediliyor...");
    saveResult("manual");
  }

  function handleCardClick() {
    if (status !== "running") return;
    if (isChanging) return;
    if (clickedThisRoundRef.current) return;

    if (!previousItemRef.current) {
      setFeedback("İlk öge geldi. Bir sonraki ögeyi bekle.");
      return;
    }

    const isSame = currentItemRef.current === previousItemRef.current;

    if (isSame) {
      setCorrect((value) => value + 1);
      setFeedback("Doğru! Aynı olanı yakaladın.");
    } else {
      setWrong((value) => value + 1);
      setFeedback("Yanlış. Bu öge bir öncekiyle aynı değildi.");
    }

    clickedThisRoundRef.current = true;
  }

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    return () => {
      clearIntervals();
    };
  }, []);

  const statusLabel = status === "ready" ? "Hazır" : status === "running" ? "Çalışıyor" : status === "paused" ? "Duraklatıldı" : "Bitti";

  return (
    <div className={themeRootClassName}>
      <FixedExerciseStage
        title="Aynı Olanı Yakala"
        subtitle={statusLabel}
        topStats={<>{!isEducationProgramMode ? <FixedExerciseStat label="Süre" value={timeLeft} /> : null}<FixedExerciseStat label="Doğru" value={correct} tone="ok" /><FixedExerciseStat label="Yanlış" value={wrong} tone="bad" /><FixedExerciseStat label="Kaçırılan" value={missed} /><FixedExerciseStat label="Skor" value={score} tone="brand" /></>}
        bottomSettings={<div className="flex flex-wrap items-end gap-1.5"><label className="flex shrink-0 flex-col gap-0.5"><span className={`text-[10px] font-semibold uppercase tracking-[0.1em] ${styles.settingsLabel}`}>Mod</span><select value={mode} onChange={(event) => setMode(event.target.value as GameMode)} disabled={status === "running" || status === "paused" || isEducationProgramMode} className={`min-h-11 rounded-xl px-2 text-xs ${styles.select}`}><option value="word">Kelime</option><option value="letter">Harf</option><option value="symbol">Sembol</option><option value="number">Rakam</option></select></label><label className="flex shrink-0 flex-col gap-0.5"><span className={`text-[10px] font-semibold uppercase tracking-[0.1em] ${styles.settingsLabel}`}>Hız</span><select value={speed} onChange={(event) => setSpeed(Number(event.target.value) as SpeedOption)} disabled={status === "running" || status === "paused" || isEducationProgramMode} className={`min-h-11 rounded-xl px-2 text-xs ${styles.select}`}>{SPEED_OPTIONS.map((option) => <option key={option} value={option}>{formatSpeed(option)}</option>)}</select></label><label className="flex shrink-0 flex-col gap-0.5" hidden={isAssignmentMode || isEducationProgramMode}><span className={`text-[10px] font-semibold uppercase tracking-[0.1em] ${styles.settingsLabel}`}>Süre</span><select value={selectedDuration} onChange={(event) => { const value = Number(event.target.value) as DurationOption; setSelectedDuration(value); if (status === "ready") setTimeLeft(value); }} disabled={status === "running" || status === "paused"} className={`min-h-11 rounded-xl px-2 text-xs ${styles.select}`}>{DURATION_OPTIONS.map((option) => <option key={option} value={option}>{option}s</option>)}</select></label></div>}
        controls={<div className="flex flex-wrap justify-center gap-1.5">{status === "ready" || status === "finished" ? <button type="button" disabled={status === "finished" && saveStatus !== "success"} onClick={startGame} className={`min-h-11 rounded-xl px-3 text-xs font-bold ${styles.primaryButton}`}>Başlat</button> : status === "running" ? <button type="button" onClick={pauseGame} className={`min-h-11 rounded-xl px-3 text-xs font-bold ${styles.pauseButton}`}>Duraklat</button> : <button type="button" onClick={resumeGame} className={`min-h-11 rounded-xl px-3 text-xs font-bold ${styles.resumeButton}`}>Devam Et</button>}<button type="button" disabled={status === "finished" && saveStatus !== "success"} onClick={newGame} className={`min-h-11 rounded-xl px-3 text-xs font-bold ${styles.secondaryButton}`}>Yeni Oyun</button><button type="button" onClick={finishExercise} disabled={status === "ready" || status === "finished" || saveStatus === "saving"} className={`min-h-11 rounded-xl px-3 text-xs font-bold ${styles.finishButton}`}>Bitir</button>{saveStatus === "error" ? <button type="button" className={`min-h-11 rounded-xl px-3 text-xs font-bold ${styles.retryButton}`} onClick={() => pendingResultRef.current && void persistResult(pendingResultRef.current)}>Yeniden Dene</button> : null}</div>}
        onExit={() => router.push("/egzersizler")}
      >
        <div className="flex h-full min-h-0 w-full flex-col overflow-hidden gap-1.5">
          <div className={`shrink-0 rounded-xl px-2.5 py-1.5 text-center text-xs font-semibold ${styles.feedbackBar}`}>{feedback}</div>
          {status === "finished" && completionStatus.state !== "idle" ? (
            <div className={`shrink-0 rounded-xl border px-3 py-2 text-center text-xs font-semibold ${completionStatus.state === "error" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-blue-200 bg-blue-50 text-blue-800"}`}>
              <p>{completionStatus.message}</p>
              {completionStatus.state === "error" && completionStatus.canRetry ? (
                <button type="button" className={`mt-2 min-h-11 rounded-xl px-3 text-xs font-bold ${styles.retryButton}`} onClick={() => void retryTaskCompletion()}>
                  Program ilerlemesini yeniden dene
                </button>
              ) : null}
            </div>
          ) : null}

          <button
            type="button"
            onClick={handleCardClick}
            disabled={status !== "running" || isChanging}
            className={`relative flex min-h-0 flex-1 w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-80 ${
              isChanging ? `scale-[0.98] ${styles.stimulusCardChanging}` : `scale-100 ${styles.stimulusCard}`
            }`}
          >
            <div key={itemVersion} className={`flex flex-col items-center justify-center transition-all duration-200 ${isChanging ? "scale-90 opacity-20" : "scale-100 opacity-100"}`}>
              <span className={`mb-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] shadow-sm ${styles.stimulusPill}`}>
                {status === "running" ? "Yeni Öge" : "Hazır"}
              </span>
              <span className="text-5xl font-black sm:text-6xl">{isChanging ? "…" : currentItem === "Hazir" ? "Hazır" : currentItem}</span>
            </div>

            {status === "running" && (
              <span
                key={`pulse-${itemVersion}`}
                className={`pointer-events-none absolute inset-3 rounded-2xl border-4 opacity-0 animate-[ping_0.45s_ease-out_1] ${styles.pulseRing}`}
              />
            )}
          </button>

          <div className="shrink-0 grid grid-cols-3 gap-1.5">
            <div className={`rounded-xl px-2 py-1.5 text-center ${styles.statOk}`}>
              <p className={`text-[10px] font-bold ${styles.statLabel}`}>Doğru</p>
              <p className={`text-sm font-black ${styles.statValueOk}`}>{correct}</p>
            </div>
            <div className={`rounded-xl px-2 py-1.5 text-center ${styles.statBad}`}>
              <p className={`text-[10px] font-bold ${styles.statLabel}`}>Yanlış</p>
              <p className={`text-sm font-black ${styles.statValueBad}`}>{wrong}</p>
            </div>
            <div className={`rounded-xl px-2 py-1.5 text-center ${styles.statWarn}`}>
              <p className={`text-[10px] font-bold ${styles.statLabel}`}>Kaçırılan</p>
              <p className={`text-sm font-black ${styles.statValueWarn}`}>{missed}</p>
            </div>
          </div>

          {status === "finished" ? (
            <div className={`shrink-0 rounded-2xl p-3 text-center ${styles.summaryCard}`}>
              <p className={`text-base font-black ${styles.summaryTitle}`}>Oyun Bitti</p>
              <p className={`mt-1 text-xs ${styles.summaryBody}`}>
                Skor: <strong>{score}</strong> | Doğru: <strong>{correct}</strong> | Yanlış: <strong>{wrong}</strong> | Kaçırılan: <strong>{missed}</strong>
              </p>
            </div>
          ) : null}
        </div>
      </FixedExerciseStage>
    </div>
  );
}
