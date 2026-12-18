"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useExerciseTimer } from "@/hooks/useExerciseTimer";
import { useEducationProgramExerciseRunning } from "@/components/education-programs/EducationProgramExerciseChrome";
import { calculateCharacterCount, formatDuration, splitTextIntoWords } from "@/lib/exercise-engine/shadowReading";
import {
  calculateGroupingReadingRemainingActiveSeconds,
  calculateGroupingReadingTotalActiveSeconds,
  hasGroupingReadingReachedAssignedDuration,
} from "@/lib/exercise-engine/groupingReading";
import { normalizeDelayMs, normalizeReadingSpeed, wordsPerMinuteToDelay } from "@/lib/exercises/timing";
import { READING_SPEED_OPTIONS, type ReadingSpeedMs } from "@/lib/exercises/readingSpeedOptions";
import { getResolvedCurrentUser } from "@/lib/auth/auth";
import { saveExerciseResultSecure, type SecureExerciseResultInput } from "@/lib/results/secureResultStorage";
import { useIsAssignmentMode } from "@/components/assignments/AssignmentTaskProvider";
import type { EducationProgramExerciseLaunchProps } from "@/lib/education-programs/exerciseLaunchProps";
import {
  pickEducationProgramRangeSettingOption,
  pickEducationProgramSettingOption,
} from "@/lib/education-programs/exerciseSettingsSchemas";
import { useEducationProgramTaskCompletion } from "@/lib/education-programs/useEducationProgramTaskCompletion";
import { getTextCategories, loadActiveReadingPracticeTextItems } from "@/lib/settings/textLibraryStorage";
import { getDisplayTextTitle, sortByCategoryAndTitle } from "@/lib/text-library/sorting";
import {
  FullscreenExerciseIntro,
  FullscreenExerciseShell,
  FULLSCREEN_PRIMARY_BUTTON_CLASS,
  FULLSCREEN_SECONDARY_BUTTON_CLASS,
  FULLSCREEN_SELECT_CLASS,
  FULLSCREEN_TOUCH_STYLE,
} from "@/components/exercises/FullscreenExerciseShell";
import { useIdilTheme } from "@/components/theme/IdilThemeProvider";
import styles from "@/components/exercises/grouping-theme.module.css";

type Phase = "setup" | "ready" | "running" | "result";
type GroupSize = 2 | 3 | 4 | 5;
type DisplayMode = "keep" | "fade";
type ScrollMode = "line" | "page";
type SpeedMode = "milliseconds" | "wordsPerMinute";
type FontSize = 14 | 16 | 18 | 20 | 22 | 24 | 26 | 28;
type TextItem = { id: string; title: string; category: string; text: string };
type Result = {
  completed: boolean;
  completedGroups: number;
  totalGroups: number;
  totalWords: number;
  totalCharacters: number;
  durationSeconds: number;
  score: number;
  successRate: number;
};

type SaveStatus = "idle" | "saving" | "success" | "error";
type NewTextNotice = {
  cumulativeActiveSeconds: number;
  remainingSeconds: number;
  completedTextCount: number;
};

const EXPECTED_RESULT_EXERCISE_TYPE = "grouping-reading";
// Result API whitelist ust siniriyla ayni (bkz. route.ts MAX_DURATION_SECONDS)
// - gercek biriken aktif sure gonderilir, yalniz bu guvenlik siniriyla kirpilir.
const MAX_RESULT_DURATION_SECONDS = 21_600;
const GROUP_SIZE_OPTIONS: GroupSize[] = [2, 3, 4, 5];
const SPEED_MODE_OPTIONS: SpeedMode[] = ["milliseconds", "wordsPerMinute"];
const CUSTOM_MILLISECONDS_OPTIONS = READING_SPEED_OPTIONS;
const CUSTOM_WORDS_PER_MINUTE_MIN = 1;
const CUSTOM_WORDS_PER_MINUTE_MAX = 2000;

const ALL = "all";
const GROUPS: GroupSize[] = [2, 3, 4, 5];
const FONTS: FontSize[] = [14, 16, 18, 20, 22, 24, 26, 28];

function groupWords(words: string[], size: GroupSize): string[][] {
  const output: string[][] = [];

  for (let i = 0; i < words.length; i += size) {
    output.push(words.slice(i, i + size));
  }

  return output;
}

export function GroupingExerciseClient({
  educationProgramLaunch,
}: {
  educationProgramLaunch?: EducationProgramExerciseLaunchProps;
} = {}) {
  const router = useRouter();
  const { theme } = useIdilTheme();
  const isLight = theme === "light";
  const themeRootClassName = [styles.themeRoot, isLight ? styles.lightTheme : styles.darkTheme].join(" ");
  const startedAtRef = useRef<number | null>(null);
  const savedRef = useRef(false);
  const areaRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLSpanElement | null>(null);
  const saveInFlightRef = useRef(false);
  const saveCompletedRef = useRef(false);
  const pendingResultRef = useRef<SecureExerciseResultInput | null>(null);
  // Egitim Programi coklu-metin biriken sure modeli: bu iki ref, ayni client
  // yasam dongusu icinde onceki metinlerde biriken aktif saniyeyi ve
  // tamamen bitirilen metin sayisini tutar - sayfa yenilenirse kaybolur
  // (kasitli, bu ilk surumun bilinen siniri).
  const cumulativeActiveSecondsRef = useRef(0);
  const completedTextCountRef = useRef(0);
  const textEndInFlightRef = useRef(false);

  const isAssignmentMode = useIsAssignmentMode();
  const isEducationProgramMode = Boolean(educationProgramLaunch);
  const assignedDurationSeconds = educationProgramLaunch?.durationSeconds ?? Number.POSITIVE_INFINITY;

  const [phase, setPhase] = useState<Phase>("setup");
  const [isTeacher, setIsTeacher] = useState(false);
  const [texts, setTexts] = useState<TextItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [category, setCategory] = useState(ALL);
  const [textId, setTextId] = useState("");
  const [groupSize, setGroupSize] = useState<GroupSize>(() =>
    pickEducationProgramSettingOption(educationProgramLaunch?.settings, "groupSize", GROUP_SIZE_OPTIONS, 2),
  );
  const [fontSize, setFontSize] = useState<FontSize>(20);
  const [displayMode, setDisplayMode] = useState<DisplayMode>("keep");
  const [scrollMode, setScrollMode] = useState<ScrollMode>("page");
  const [speedMode, setSpeedMode] = useState<SpeedMode>(() =>
    pickEducationProgramSettingOption(educationProgramLaunch?.settings, "speedMode", SPEED_MODE_OPTIONS, "milliseconds"),
  );
  const [customMilliseconds, setCustomMilliseconds] = useState(() =>
    pickEducationProgramSettingOption(educationProgramLaunch?.settings, "customMilliseconds", CUSTOM_MILLISECONDS_OPTIONS, 500),
  );
  const [customWordsPerMinute, setCustomWordsPerMinute] = useState(() =>
    pickEducationProgramRangeSettingOption(
      educationProgramLaunch?.settings,
      "customWordsPerMinute",
      CUSTOM_WORDS_PER_MINUTE_MIN,
      CUSTOM_WORDS_PER_MINUTE_MAX,
      300,
    ),
  );
  const [customWordsPerMinuteInput, setCustomWordsPerMinuteInput] = useState(() =>
    String(
      pickEducationProgramRangeSettingOption(
        educationProgramLaunch?.settings,
        "customWordsPerMinute",
        CUSTOM_WORDS_PER_MINUTE_MIN,
        CUSTOM_WORDS_PER_MINUTE_MAX,
        300,
      ),
    ),
  );
  const [readingSpeedError, setReadingSpeedError] = useState<string | null>(null);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEducationProgramExerciseRunning(isEducationProgramMode && phase === "running" && !paused);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [saveMessage, setSaveMessage] = useState("");
  const [newTextNotice, setNewTextNotice] = useState<NewTextNotice | null>(null);

  const educationProgramTaskId =
    isEducationProgramMode && !isAssignmentMode ? educationProgramLaunch?.taskId : undefined;
  const { completionStatus, completeTaskAfterResultSave, retryTaskCompletion } =
    useEducationProgramTaskCompletion(educationProgramTaskId, EXPECTED_RESULT_EXERCISE_TYPE);

  useEffect(() => {
    void (async () => {
      setIsTeacher(getResolvedCurrentUser()?.role === "teacher");

      const loaded = await loadActiveReadingPracticeTextItems();
      const items = loaded.items.map((item) => ({
        id: item.id,
        title: item.title,
        category: item.category,
        text: item.content,
      }));

      setTexts(items);
      setTextId(items[0]?.id ?? "");
      setLoadError(loaded.error);
      setLoading(false);
    })();
  }, []);

  const categories = useMemo(() => [ALL, ...getTextCategories()], []);

  const sortedTexts = useMemo(() => {
    const categoryOrder = categories.filter((item) => item !== ALL);
    return sortByCategoryAndTitle(texts, { categoryOrder });
  }, [categories, texts]);

  const filtered = useMemo(() => {
    return category === ALL ? sortedTexts : sortedTexts.filter((item) => item.category === category);
  }, [category, sortedTexts]);

  const resolvedTextId = filtered.some((item) => item.id === textId) ? textId : (filtered[0]?.id ?? "");
  const selected = sortedTexts.find((item) => item.id === resolvedTextId) ?? null;

  const words = useMemo(() => {
    return selected ? splitTextIntoWords(selected.text) : [];
  }, [selected]);

  const groups = useMemo(() => groupWords(words, groupSize), [groupSize, words]);

  const totalGroups = groups.length;
  const totalWords = words.length;
  const totalCharacters = selected ? calculateCharacterCount(selected.text) : 0;

  const safeMilliseconds = normalizeDelayMs(customMilliseconds, 500, 50, 5000);
  const safeWordsPerMinute = normalizeReadingSpeed(customWordsPerMinute, 300, 1);
  const currentGroupWordCount = groups[index]?.length || groupSize;

  const intervalMs = useMemo(
    () => speedMode === "milliseconds"
      ? safeMilliseconds
      : wordsPerMinuteToDelay(safeWordsPerMinute, groupSize),
    [groupSize, safeMilliseconds, safeWordsPerMinute, speedMode],
  );

  const timerDelayMs = useMemo(
    () => speedMode === "milliseconds"
      ? safeMilliseconds
      : wordsPerMinuteToDelay(safeWordsPerMinute, currentGroupWordCount),
    [currentGroupWordCount, safeMilliseconds, safeWordsPerMinute, speedMode],
  );
  const transitionSeconds = timerDelayMs / 1000;
  const transitionSecondsLabel = transitionSeconds >= 10
    ? transitionSeconds.toFixed(0)
    : transitionSeconds >= 1
      ? transitionSeconds.toFixed(1)
      : transitionSeconds.toFixed(2);

  const commitWordsPerMinuteInput = useCallback((rawValue: string): boolean => {
    if (rawValue.trim() === "") {
      setReadingSpeedError("Okuma hızı 1 veya daha büyük bir sayı olmalıdır.");
      setCustomWordsPerMinuteInput(String(customWordsPerMinute));
      return false;
    }

    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setReadingSpeedError("Okuma hızı 1 veya daha büyük bir sayı olmalıdır.");
      setCustomWordsPerMinuteInput(String(customWordsPerMinute));
      return false;
    }

    const nextSpeed = Math.max(1, Math.round(parsed));
    setCustomWordsPerMinute(nextSpeed);
    setCustomWordsPerMinuteInput(String(nextSpeed));
    setReadingSpeedError(null);
    return true;
  }, [customWordsPerMinute]);

  const estimatedSeconds = Math.max(1, Math.ceil((totalGroups * intervalMs) / 1000));
  const estimatedWpm = Math.round((totalWords / estimatedSeconds) * 60);

  const completedGroups = phase === "running" ? Math.min(index + 1, totalGroups) : 0;
  const progress = totalGroups ? Math.round((completedGroups / totalGroups) * 100) : 0;

  const persistResult = useCallback(
    async (payload: SecureExerciseResultInput) => {
      if (saveInFlightRef.current || saveCompletedRef.current) {
        return;
      }

      saveInFlightRef.current = true;
      setSaveStatus("saving");
      setSaveMessage("Sonuç kaydediliyor...");

      try {
        const saved = await saveExerciseResultSecure(payload);
        saveCompletedRef.current = true;
        setSaveStatus("success");
        setSaveMessage(
          saved.assignmentCompletionStatus === "failed"
            ? "Sonuç kaydedildi ancak görev tamamlanamadı."
            : "Sonuç başarıyla kaydedildi.",
        );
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

  const reset = useCallback(() => {
    savedRef.current = true;
    startedAtRef.current = null;
    setIndex(0);
    setElapsed(0);
    setPaused(false);
    setResult(null);
    setPhase("ready");
    areaRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    saveInFlightRef.current = false;
    saveCompletedRef.current = false;
    pendingResultRef.current = null;
    setSaveStatus("idle");
    setSaveMessage("");
  }, []);

  const finish = useCallback(
    (completed: boolean) => {
      if (!selected || !totalGroups || savedRef.current) {
        return;
      }

      savedRef.current = true;

      const done = completed ? totalGroups : Math.min(index + 1, totalGroups);
      const successRate = Math.round((done / totalGroups) * 100);
      // Egitim Programi modunda sure, biriken (onceki metinler + bu metin)
      // yalniz-aktif-calisirken-artan toplam saniyeden gelir - Date.now() farki
      // KULLANILMAZ (pause suresini de icerebilir). Standalone modda mevcut
      // davranis (Date.now() farki, yoksa elapsed) aynen korunur.
      const durationSeconds = isEducationProgramMode
        ? Math.max(1, cumulativeActiveSecondsRef.current)
        : Math.max(1, startedAtRef.current ? Math.round((Date.now() - startedAtRef.current) / 1000) : elapsed);

      const payload = {
        exerciseType: "grouping-reading",
        exerciseTitle: "Gruplama Çalışması",
        durationSeconds,
        correctCount: 0,
        wrongCount: 0,
        score: successRate,
        successRate,
        details: {
          textTitle: selected.title,
          category: selected.category,
          groupSize,
          speedMode,
          intervalMs,
          customMilliseconds: safeMilliseconds,
          customWordsPerMinute: safeWordsPerMinute,
          fontSize,
          displayMode,
          scrollMode,
          totalWords,
          totalCharacters,
          completedGroups: done,
          totalGroups,
          estimatedWordsPerMinute: estimatedWpm,
          ...(isEducationProgramMode
            ? {
                completedTextCount: completed
                  ? completedTextCountRef.current + 1
                  : completedTextCountRef.current,
                assignedDurationSeconds: educationProgramLaunch?.durationSeconds ?? 0,
                cumulativeActiveSeconds: Math.min(cumulativeActiveSecondsRef.current, MAX_RESULT_DURATION_SECONDS),
                lastTextId: selected.id,
              }
            : {}),
        },
      } satisfies SecureExerciseResultInput;

      setResult({
        completed,
        completedGroups: done,
        totalGroups,
        totalWords,
        totalCharacters,
        durationSeconds,
        score: successRate,
        successRate,
      });

      setPaused(false);
      setPhase("result");
      pendingResultRef.current = payload;
      void persistResult(payload);
    },
    [
      displayMode,
      educationProgramLaunch?.durationSeconds,
      elapsed,
      estimatedWpm,
      fontSize,
      groupSize,
      index,
      intervalMs,
      isEducationProgramMode,
      persistResult,
      safeMilliseconds,
      safeWordsPerMinute,
      scrollMode,
      selected,
      speedMode,
      totalCharacters,
      totalGroups,
      totalWords,
    ],
  );

  const handleTextEnd = useCallback(
    (completedText: boolean) => {
      if (!isEducationProgramMode) {
        finish(completedText);
        return;
      }

      if (textEndInFlightRef.current) {
        return;
      }
      textEndInFlightRef.current = true;

      const nextTotalActiveSeconds = calculateGroupingReadingTotalActiveSeconds(
        cumulativeActiveSecondsRef.current,
        elapsed,
      );
      cumulativeActiveSecondsRef.current = nextTotalActiveSeconds;

      if (completedText) {
        completedTextCountRef.current += 1;
      }

      if (hasGroupingReadingReachedAssignedDuration(assignedDurationSeconds, nextTotalActiveSeconds, 0)) {
        finish(completedText);
        return;
      }

      textEndInFlightRef.current = false;
      setNewTextNotice({
        cumulativeActiveSeconds: nextTotalActiveSeconds,
        remainingSeconds: calculateGroupingReadingRemainingActiveSeconds(
          assignedDurationSeconds,
          nextTotalActiveSeconds,
          0,
        ),
        completedTextCount: completedTextCountRef.current,
      });
      reset();
    },
    [assignedDurationSeconds, elapsed, finish, isEducationProgramMode, reset],
  );

  const handleRestart = () => {
    // "Yeniden Baslat", ayni Egitim Programi gorevi icinde yeni bir metne
    // gecmekten FARKLI bir eylemdir: butun gorevi bastan baslatir, bu yuzden
    // biriken sure/tamamlanan metin sayacini da sifirlar. reset() (metinler
    // arasi gecis) bunlara bilerek dokunmaz.
    cumulativeActiveSecondsRef.current = 0;
    completedTextCountRef.current = 0;
    textEndInFlightRef.current = false;
    setNewTextNotice(null);
    reset();
  };

  const advanceGroup = useCallback(() => {
    if (index >= totalGroups - 1) {
      handleTextEnd(true);
      return;
    }

    setIndex((current) => Math.min(current + 1, totalGroups - 1));
  }, [handleTextEnd, index, totalGroups]);

  useExerciseTimer({
    running: phase === "running" && totalGroups > 0,
    paused,
    delayMs: totalGroups > 0 ? timerDelayMs : null,
    onTick: advanceGroup,
  });

  useEffect(() => {
    if (phase !== "running" || paused) {
      return;
    }

    const id = window.setInterval(() => {
      setElapsed((value) => value + 1);
    }, 1000);

    return () => window.clearInterval(id);
  }, [paused, phase]);

  // Ogretmenin belirledigi gorev suresi bir metnin ORTASINDA dolabilir - bu
  // efekt, mevcut tek aktif-saniye sayacini (elapsed) izleyerek bunu yakalar;
  // ikinci/bagimsiz bir setInterval KURULMAZ.
  useEffect(() => {
    if (!isEducationProgramMode || phase !== "running" || paused) {
      return;
    }

    if (hasGroupingReadingReachedAssignedDuration(assignedDurationSeconds, cumulativeActiveSecondsRef.current, elapsed)) {
      handleTextEnd(false);
    }
  }, [assignedDurationSeconds, elapsed, handleTextEnd, isEducationProgramMode, paused, phase]);

  useEffect(() => {
    if (phase === "running" && !paused) {
      activeRef.current?.scrollIntoView({
        behavior: "auto",
        block: scrollMode === "line" ? "nearest" : "center",
      });
    }
  }, [index, paused, phase, scrollMode]);

  const startExercise = () => {
    if (!selected || !totalGroups) {
      return;
    }

    if (speedMode === "wordsPerMinute" && !commitWordsPerMinuteInput(customWordsPerMinuteInput)) {
      return;
    }

    savedRef.current = false;
    startedAtRef.current = Date.now();
    setIndex(0);
    setElapsed(0);
    setPaused(false);
    setResult(null);
    setPhase("running");
    setNewTextNotice(null);
    textEndInFlightRef.current = false;
  };

  const controls = (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-9">
      <label className="flex flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase text-slate-500 ${styles.settingsLabel}`}>Kategori</span>
        <select
          className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}
          value={category}
          disabled={phase === "running" && !paused}
          onChange={(event) => {
            setCategory(event.target.value);
            setTextId("");
            reset();
          }}
        >
          {categories.map((item) => (
            <option key={item} value={item}>
              {item === ALL ? "Tümü" : item}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase text-slate-500 ${styles.settingsLabel}`}>Metin</span>
        <select
          className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}
          value={resolvedTextId}
          disabled={phase === "running" && !paused}
          onChange={(event) => {
            setTextId(event.target.value);
            reset();
          }}
        >
          {filtered.map((item) => (
            <option key={item.id} value={item.id}>
              {getDisplayTextTitle(item.title)}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase text-slate-500 ${styles.settingsLabel}`}>Grup</span>
        <select
          className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}
          value={groupSize}
          disabled={(phase === "running" && !paused) || isEducationProgramMode}
          onChange={(event) => {
            const nextGroupSize = Number(event.target.value);
            if (!Number.isFinite(nextGroupSize)) return;
            setGroupSize(nextGroupSize as GroupSize);
            reset();
          }}
        >
          {GROUPS.map((value) => (
            <option key={value} value={value}>
              {value} Kelime
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase text-slate-500 ${styles.settingsLabel}`}>Hız Menüsü</span>
        <select
          className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}
          value={speedMode}
          disabled={isEducationProgramMode}
          onChange={(event) => {
            const nextMode = event.target.value as SpeedMode;
            setSpeedMode(nextMode);
            if (nextMode === "wordsPerMinute") {
              setCustomWordsPerMinuteInput(String(safeWordsPerMinute));
              setReadingSpeedError(null);
            }
          }}
        >
          <option value="milliseconds">Atlama Hızı</option>
          <option value="wordsPerMinute">Okuma Hızı</option>
        </select>
      </label>

      {speedMode === "milliseconds" ? (
        <label className="flex flex-col gap-1">
          <span className={`text-[11px] font-semibold uppercase text-slate-500 ${styles.settingsLabel}`}>Milisaniye</span>
          <select
            className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}
            value={customMilliseconds}
            disabled={isEducationProgramMode}
            onChange={(event) => {
              const nextSpeed = Number(event.target.value);
              if (!Number.isFinite(nextSpeed)) return;
              setCustomMilliseconds(nextSpeed as ReadingSpeedMs);
            }}
          >
            {CUSTOM_MILLISECONDS_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value} ms
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className="flex flex-col gap-1">
          <span className={`text-[11px] font-semibold uppercase text-slate-500 ${styles.settingsLabel}`}>Okuma Hızı (kelime/dk)</span>
          <input
            className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}
            type="number"
            step={1}
            inputMode="numeric"
            value={customWordsPerMinuteInput}
            disabled={isEducationProgramMode}
            onChange={(event) => {
              const rawValue = event.target.value;
              setCustomWordsPerMinuteInput(rawValue);

              if (rawValue.trim() === "") {
                setReadingSpeedError(null);
                return;
              }

              const parsed = Number(rawValue);
              if (!Number.isFinite(parsed) || parsed < 1) {
                setReadingSpeedError("Okuma hızı 1 veya daha büyük bir sayı olmalıdır.");
                return;
              }

              setCustomWordsPerMinute(Math.max(1, Math.round(parsed)));
              setReadingSpeedError(null);
            }}
            onBlur={() => {
              void commitWordsPerMinuteInput(customWordsPerMinuteInput);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                void commitWordsPerMinuteInput(customWordsPerMinuteInput);
              }
            }}
          />
          {readingSpeedError ? <p className={`text-xs font-semibold text-red-700 ${styles.errorText}`}>{readingSpeedError}</p> : null}
          <p className={`text-[11px] text-slate-500 ${styles.helperText}`}>Geçiş süresi: {transitionSecondsLabel.replace(".", ",")} saniye</p>
          {safeWordsPerMinute > 1500 ? <p className={`text-[11px] text-amber-700 ${styles.warnText}`}>Çok yüksek hızlarda kelimeler çok kısa süre görünür.</p> : null}
        </label>
      )}

      <label className="flex flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase text-slate-500 ${styles.settingsLabel}`}>Gorunum</span>
        <select
          className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}
          value={displayMode}
          disabled={phase === "running" && !paused}
          onChange={(event) => {
            setDisplayMode(event.target.value as DisplayMode);
            reset();
          }}
        >
          <option value="keep">Silinmeden</option>
          <option value="fade">Silinerek</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase text-slate-500 ${styles.settingsLabel}`}>Kaydirma</span>
        <select
          className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}
          value={scrollMode}
          disabled={phase === "running" && !paused}
          onChange={(event) => setScrollMode(event.target.value as ScrollMode)}
        >
          <option value="line">Satir Kaydir</option>
          <option value="page">Sayfa Kaydir</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase text-slate-500 ${styles.settingsLabel}`}>Yazı boyutu</span>
        <select
          className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}
          value={fontSize}
          disabled={phase === "running" && !paused}
          onChange={(event) => setFontSize(Number(event.target.value) as FontSize)}
        >
          {FONTS.map((value) => (
            <option key={value} value={value}>
              {value}px
            </option>
          ))}
        </select>
      </label>

      <div className="sm:col-span-2 lg:col-span-4 xl:col-span-1 grid gap-2">
        {phase === "ready" ? (
          <button
            className={`${FULLSCREEN_PRIMARY_BUTTON_CLASS} min-h-[42px] ${styles.primaryButtonOverride}`}
            style={FULLSCREEN_TOUCH_STYLE}
            onClick={startExercise}
          >
            {newTextNotice ? "Yeni Metinle Devam Et" : "Başlat"}
          </button>
        ) : (
          <>
            <button
              className={`${FULLSCREEN_PRIMARY_BUTTON_CLASS} min-h-[42px] ${styles.primaryButtonOverride}`}
              style={FULLSCREEN_TOUCH_STYLE}
              onClick={() => setPaused((value) => !value)}
            >
              {paused ? "Devam Et" : "Duraklat"}
            </button>
            <div className="flex gap-2">
              <button className={`${FULLSCREEN_SECONDARY_BUTTON_CLASS} min-h-[40px] flex-1 ${styles.secondaryButtonOverride}`} onClick={handleRestart}>
                Yeniden
              </button>
              <button className={`${FULLSCREEN_SECONDARY_BUTTON_CLASS} min-h-[40px] flex-1 ${styles.secondaryButtonOverride}`} onClick={() => handleTextEnd(false)}>
                Bitir
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  if (phase === "setup") {
    return (
      <div className={themeRootClassName}>
        <FullscreenExerciseIntro
          title="Gruplama Çalışması"
          description="Kelime gruplarini tek bakista algilama ve okuma alanini gelistirme calismasi."
          buttonLabel="Eğitime Başla"
          onStart={() => {
            savedRef.current = false;
            setPhase("ready");
            textEndInFlightRef.current = false;
          }}
        />
      </div>
    );
  }

  if (phase === "result" && result && selected) {
    return (
      <div className={themeRootClassName}>
      <section className={`idil-card p-5 md:p-7 ${styles.resultCardOverride}`}>
        <h2 className={`text-2xl font-bold ${styles.resultTitle}`}>Gruplama Çalışması Sonucu</h2>
        <p className={`mt-1 text-sm text-[var(--muted)] ${styles.resultMuted}`}>
          {saveStatus === "success"
            ? result.completed
              ? "Metin tamamlandi."
              : "Egzersiz erken bitirildi."
            : saveMessage}
        </p>
        {saveStatus === "error" ? (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
            <p>{saveMessage}</p>
            <button
              type="button"
              className="mt-2 min-h-11 rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white"
              onClick={() => {
                const pending = pendingResultRef.current;
                if (pending) {
                  saveCompletedRef.current = false;
                  void persistResult(pending);
                }
              }}
            >
              Yeniden Dene
            </button>
          </div>
        ) : null}
        {completionStatus.state !== "idle" ? (
          <div
            className={`mt-3 rounded-xl border px-3 py-2 text-sm font-semibold ${
              completionStatus.state === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-slate-200 bg-white text-slate-800"
            }`}
          >
            <p>{completionStatus.message}</p>
            {completionStatus.state === "error" && completionStatus.canRetry ? (
              <button
                type="button"
                className="mt-2 min-h-11 rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white"
                onClick={() => void retryTaskCompletion()}
              >
                Program ilerlemesini yeniden dene
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Basari", `${result.successRate}%`],
            ["Grup", `${result.completedGroups}/${result.totalGroups}`],
            ["Kelime", result.totalWords],
            ["Süre", formatDuration(result.durationSeconds)],
          ].map(([label, value]) => (
            <article key={String(label)} className={`rounded-2xl border border-red-100 bg-red-50 p-4 text-center ${styles.resultStatTile}`}>
              <p className={`text-xs uppercase text-slate-500 ${styles.resultStatLabel}`}>{label}</p>
              <p className={`mt-2 text-3xl font-extrabold text-slate-900 ${styles.resultStatValue}`}>{value}</p>
            </article>
          ))}
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button className={`${FULLSCREEN_PRIMARY_BUTTON_CLASS} ${styles.primaryButtonOverride}`} onClick={handleRestart} disabled={saveStatus !== "success"}>
            Yeniden Başlat
          </button>
          <button
            className={`${FULLSCREEN_PRIMARY_BUTTON_CLASS} ${styles.primaryButtonOverride}`}
            disabled={saveStatus !== "success"}
            onClick={() =>
              router.push(
                `/sonuc?exerciseType=grouping-reading&correct=0&wrong=0&successRate=${result.successRate}&score=${result.score}`,
              )
            }
          >
            Ortak sonuç
          </button>
        </div>

        <Link
          href="/egzersizler"
          className={`mt-3 inline-flex min-h-[56px] w-full items-center justify-center rounded-2xl border border-red-200 bg-white font-bold text-red-800 ${styles.secondaryButtonOverride}`}
        >
          Egzersizlere Don
        </Link>
      </section>
      </div>
    );
  }

  return (
    <div className={themeRootClassName}>
    <FullscreenExerciseShell
      title="Gruplama Çalışması"
      subtitle={phase === "ready" ? "Hazırlık modu" : (selected?.title ?? "Çalışma")}
      stats={[
        { label: "Grup", value: `${groupSize} kelime` },
        {
          label: "Hız",
          value: speedMode === "milliseconds" ? `${intervalMs} ms` : `${safeWordsPerMinute} kelime/dk`,
        },
        { label: "Süre", value: formatDuration(elapsed) },
        { label: "Gorunum", value: displayMode === "fade" ? "Silinerek" : "Sabit" },
        { label: "Yazı boyutu", value: `${fontSize}px` },
      ]}
      footer={controls}
      stageClassName={`exercise-stage-fit flex h-full min-h-0 w-full flex-col items-center justify-center overflow-hidden rounded-[20px] border border-white/80 bg-white p-2 shadow-lg md:rounded-[28px] md:p-4 ${styles.stageOverride}`}
    >
      {loading ? (
        <p className="font-bold">Metinler yükleniyor...</p>
      ) : loadError ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 p-5 font-bold text-red-900">{loadError}</p>
      ) : !texts.length ? (
        <div className="text-center">
          <p className="font-bold">Etkin metin bulunamadı.</p>
          {isTeacher ? (
            <Link
              href="/ogretmen/icerik-yonetimi/metin-kutuphanesi"
              className="mt-3 inline-flex rounded-xl bg-[var(--brand)] px-4 py-3 font-bold text-white"
            >
              Metin Ekle
            </Link>
          ) : null}
        </div>
      ) : totalGroups === 0 ? (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-5 font-bold text-amber-900">
          Çalıştırılacak içerik bulunamadı.
        </p>
      ) : phase === "ready" ? (
        <div className="text-center">
          {isEducationProgramMode && newTextNotice ? (
            <div className={`mx-auto mb-4 flex w-full max-w-2xl flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-4 text-center shadow-sm ${styles.noticeInfo}`}>
              <p className="text-sm font-bold text-slate-900">Görev süreniz henüz dolmadı</p>
              <p className="text-xs text-slate-700">
                Bu metni tamamladınız. Görevi tamamlamak için yeni bir metin seçerek devam etmelisiniz.
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-slate-800">
                <span>Tamamlanan süre: {formatDuration(newTextNotice.cumulativeActiveSeconds)}</span>
                <span>
                  Kalan süre:{" "}
                  {Number.isFinite(newTextNotice.remainingSeconds) ? formatDuration(newTextNotice.remainingSeconds) : "—"}
                </span>
                <span>Tamamlanan metin: {newTextNotice.completedTextCount}</span>
              </div>
            </div>
          ) : null}
          <h2 className="text-xl font-black md:text-3xl">Ayarlarını seç, hazır olduğunda başlat.</h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-500">
            Aktif grubun orta noktasina odaklan. Golge kalktikca kelimeleri tek bakista gormeye calis.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs font-bold sm:grid-cols-4 md:text-sm">
            <span>Kelime: {totalWords}</span>
            <span>Grup: {totalGroups}</span>
            <span>Tahmini: {formatDuration(estimatedSeconds)}</span>
                  <span>Hız: {estimatedWpm} kelime/dk</span>
          </div>
        </div>
      ) : (
        <div className="flex h-full min-h-0 w-full max-w-6xl flex-col gap-1.5 md:gap-3">
          <div
            ref={areaRef}
            className={`min-h-0 flex-1 overflow-y-auto rounded-[18px] border border-red-100 bg-white p-2 md:rounded-[24px] md:p-4 ${styles.readingArea}`}
            style={{ fontSize: `${fontSize}px`, lineHeight: 2 }}
          >
            {groups.map((group, groupIndex) => {
              const active = groupIndex === index;
              const past = groupIndex < index;

              return (
                <span
                  key={`${group.join("-")}-${groupIndex}`}
                  ref={active ? activeRef : null}
                  className={`relative mr-2 mb-2 inline-flex rounded-lg px-2 py-1 transition ${
                    active
                      ? "bg-white text-slate-950 shadow-[0_0_0_2px_rgba(220,38,38,0.5)]"
                      : displayMode === "fade" && past
                        ? "text-slate-300 opacity-25"
                        : "bg-slate-900/75 text-transparent [text-shadow:0_0_8px_rgba(255,255,255,0.65)]"
                  }`}
                >
                  {group.join(" ")}
                </span>
              );
            })}
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs font-bold md:text-sm">
              <span>{progress}% tamamlandi</span>
              <span>
                {completedGroups}/{totalGroups}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-red-500 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </FullscreenExerciseShell>
    </div>
  );
}
