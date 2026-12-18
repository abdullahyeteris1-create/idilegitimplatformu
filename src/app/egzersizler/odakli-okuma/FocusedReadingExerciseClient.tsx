"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { ExerciseNavigationControls } from "@/components/exercises/ExerciseNavigationControls";
import { useExerciseTimer } from "@/hooks/useExerciseTimer";
import {
  calculateCharacterCount,
  calculateIntervalMs,
  calculateReadingDuration,
  createWordBlocks,
  formatDuration,
  splitTextIntoWords,
  type ShadowReadingSpeedMode,
} from "@/lib/exercise-engine/shadowReading";
import { getResolvedCurrentUser } from "@/lib/auth/auth";
import { normalizeReadingSpeed } from "@/lib/exercises/timing";
import { saveExerciseResultSecure, type SecureExerciseResultInput } from "@/lib/results/secureResultStorage";
import { getTextCategories, loadActiveReadingPracticeTextItems, type TextLibraryLoadResult } from "@/lib/settings/textLibraryStorage";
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
import styles from "@/components/exercises/focused-reading-theme.module.css";

type ExercisePhase = "setup" | "ready" | "running" | "result";
type BlockSize = 1 | 2 | 3 | 4 | 5;
type JumpSpeedMs = number;
type WordsPerMinute = number;
type FontSizePx = 20 | 24 | 28 | 32 | 36 | 40 | 44 | 48 | 56;
type ReadableText = {
  id: string;
  title: string;
  category: string;
  text: string;
};
type FocusedReadingResult = {
  completed: boolean;
  completedBlocks: number;
  totalBlocks: number;
  totalWords: number;
  totalCharacters: number;
  durationSeconds: number;
  estimatedDurationSeconds: number;
  score: number;
  successRate: number;
  intervalMs: number;
};

const BLOCK_SIZE_OPTIONS: BlockSize[] = [1, 2, 3, 4, 5];
const JUMP_SPEED_OPTIONS: JumpSpeedMs[] = [
  ...Array.from({ length: 20 }, (_, index) => (index + 1) * 50),
  1100,
  2000,
  5000,
];
const FONT_SIZE_OPTIONS: FontSizePx[] = [20, 24, 28, 32, 36, 40, 44, 48, 56];

const ACTION_BUTTON_CLASS =
  "relative z-50 w-full min-h-[56px] cursor-pointer select-none touch-manipulation pointer-events-auto rounded-2xl border border-red-900/30 bg-[var(--brand)] px-5 py-4 text-base font-bold text-white shadow-md shadow-red-200 transition active:scale-[0.98] hover:bg-[var(--brand-strong)] disabled:cursor-not-allowed disabled:opacity-60";
const ALL_CATEGORIES = "all";

const TOUCH_STYLE: CSSProperties = {
  touchAction: "manipulation",
  WebkitTapHighlightColor: "transparent",
};

function normalizeWordsPerMinute(value: number): number {
  return normalizeReadingSpeed(value, 150, 50, 1000);
}

export function FocusedReadingExerciseClient() {
  const router = useRouter();
  const { theme } = useIdilTheme();
  const isLight = theme === "light";
  const themeRootClassName = [styles.themeRoot, isLight ? styles.lightTheme : styles.darkTheme].join(" ");
  const saveLockRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<ExercisePhase>("setup");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "success" | "error">("idle");
  const [saveMessage, setSaveMessage] = useState("");
  const [isTeacher, setIsTeacher] = useState(false);
  const [libraryTexts, setLibraryTexts] = useState<ReadableText[]>([]);
  const [category, setCategory] = useState(ALL_CATEGORIES);
  const [textId, setTextId] = useState<string>("");
  const [isLoadingTexts, setIsLoadingTexts] = useState(true);
  const [textLoadError, setTextLoadError] = useState<string | null>(null);
  const [textDiagnostics, setTextDiagnostics] = useState<TextLibraryLoadResult["diagnostics"] | null>(null);
  const [blockSize, setBlockSize] = useState<BlockSize>(2);
  const [speedMode, setSpeedMode] = useState<ShadowReadingSpeedMode>("interval");
  const [intervalInputMs, setIntervalInputMs] = useState<JumpSpeedMs>(500);
  const [wordsPerMinute, setWordsPerMinute] = useState<WordsPerMinute>(150);
  const [fontSize, setFontSize] = useState<FontSizePx>(40);

  const [currentBlockIndex, setCurrentBlockIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [result, setResult] = useState<FocusedReadingResult | null>(null);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void (async () => {
        setIsTeacher(getResolvedCurrentUser()?.role === "teacher");
        setIsLoadingTexts(true);
        setTextLoadError(null);

        const result = await loadActiveReadingPracticeTextItems();
        const activeTexts = result.items.map((item) => ({
          id: item.id,
          title: item.title,
          category: item.category,
          text: item.content,
        }));

        setLibraryTexts(activeTexts);
        setTextLoadError(result.error);
        setTextDiagnostics(result.diagnostics ?? null);
        setTextId(activeTexts[0]?.id ?? "");
        setCategory(ALL_CATEGORIES);
        setIsLoadingTexts(false);
      })();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  const availableTexts = useMemo<ReadableText[]>(() => {
    return libraryTexts;
  }, [libraryTexts]);

  const hasActiveTexts = availableTexts.length > 0;

  const availableCategories = useMemo<string[]>(() => {
    return [ALL_CATEGORIES, ...getTextCategories()];
  }, []);

  const sortedTexts = useMemo<ReadableText[]>(() => {
    const categoryOrder = availableCategories.filter((item) => item !== ALL_CATEGORIES);
    return sortByCategoryAndTitle(availableTexts, { categoryOrder });
  }, [availableCategories, availableTexts]);

  const resolvedCategory = useMemo(() => {
    return availableCategories.includes(category) ? category : ALL_CATEGORIES;
  }, [availableCategories, category]);

  const textsByCategory = useMemo(() => {
    if (resolvedCategory === ALL_CATEGORIES) {
      return sortedTexts;
    }

    return sortedTexts.filter((item) => item.category === resolvedCategory);
  }, [resolvedCategory, sortedTexts]);

  const resolvedTextId = useMemo(() => {
    if (textsByCategory.length === 0) {
      return "";
    }

    const exists = textsByCategory.some((item) => item.id === textId);
    return exists ? textId : textsByCategory[0].id;
  }, [textId, textsByCategory]);

  const selectedText = useMemo(() => {
    return sortedTexts.find((item) => item.id === resolvedTextId) ?? null;
  }, [resolvedTextId, sortedTexts]);

  const words = useMemo(() => {
    if (!selectedText) {
      return [];
    }

    return splitTextIntoWords(selectedText.text);
  }, [selectedText]);

  const blocks = useMemo(() => {
    return createWordBlocks(words, blockSize);
  }, [blockSize, words]);

  const totalBlocks = blocks.length;
  const totalWords = words.length;
  const totalCharacters = selectedText ? calculateCharacterCount(selectedText.text) : 0;
  const safeWordsPerMinute = normalizeWordsPerMinute(wordsPerMinute);
  const currentBlockWordCount = blocks[currentBlockIndex]
    ? blocks[currentBlockIndex].split(/\s+/).filter(Boolean).length
    : blockSize;

  const intervalMs = useMemo(() => {
    return calculateIntervalMs({
      mode: speedMode,
      blockSize,
      intervalMs: intervalInputMs,
      wordsPerMinute: safeWordsPerMinute,
    });
  }, [blockSize, intervalInputMs, safeWordsPerMinute, speedMode]);

  const timerDelayMs = useMemo(() => {
    return calculateIntervalMs({
      mode: speedMode,
      blockSize: currentBlockWordCount,
      intervalMs: intervalInputMs,
      wordsPerMinute: safeWordsPerMinute,
    });
  }, [currentBlockWordCount, intervalInputMs, safeWordsPerMinute, speedMode]);

  const estimatedDurationSeconds = useMemo(() => {
    return calculateReadingDuration({
      mode: speedMode,
      blockSize,
      intervalMs: intervalInputMs,
      wordsPerMinute: safeWordsPerMinute,
      totalWords,
    });
  }, [blockSize, intervalInputMs, safeWordsPerMinute, speedMode, totalWords]);

  const speedLabel =
    speedMode === "interval"
      ? `Atlama hızı: ${intervalMs} ms`
      : `Okuma hızı: ${safeWordsPerMinute} kelime/dk`;

  const activeBlock = blocks[currentBlockIndex] ?? "";
  const completedBlocks = phase === "running" ? Math.min(currentBlockIndex + 1, totalBlocks) : 0;
  const progressPercent = totalBlocks === 0 ? 0 : Math.round((completedBlocks / totalBlocks) * 100);

  const persistResult = useCallback(async (payload: SecureExerciseResultInput) => {
    setSaveStatus("saving");
    setSaveMessage("Sonuç kaydediliyor...");
    try {
      const saved = await saveExerciseResultSecure(payload);
      setSaveStatus("success");
      setSaveMessage(saved.assignmentCompletionStatus === "failed"
        ? "Sonuç kaydedildi ancak görev tamamlanamadı."
        : "Sonuç başarıyla kaydedildi.");
    } catch {
      setSaveStatus("error");
      setSaveMessage("Sonuç kaydedilemedi. Lütfen tekrar deneyin.");
    }
  }, []);

  const finalizeExercise = useCallback((completed: boolean) => {
    if (!selectedText || totalBlocks === 0 || saveLockRef.current) {
      return;
    }

    saveLockRef.current = true;
    const safeCompletedBlocks = completed ? totalBlocks : Math.min(currentBlockIndex + 1, totalBlocks);
    const completedPercent = Math.round((safeCompletedBlocks / totalBlocks) * 100);
    const score = completedPercent;
    const startedAt = startedAtRef.current;
    const durationSeconds = Math.max(
      1,
      startedAt ? Math.round((Date.now() - startedAt) / 1000) : elapsedSeconds,
    );

    const payload = {
      exerciseType: "focused-reading",
      exerciseTitle: "Odaklı Okuma",
      durationSeconds,
      correctCount: 0,
      wrongCount: 0,
      score,
      successRate: completedPercent,
      details: {
        category: selectedText.category,
        textTitle: selectedText.title,
        totalWords,
        totalCharacters,
        blockSize,
        speedMode,
        intervalMs,
        wordsPerMinute: speedMode === "wpm" ? safeWordsPerMinute : undefined,
        fontSize,
        completedBlocks: safeCompletedBlocks,
        totalBlocks,
        progressPercent: completedPercent,
        completedPercent,
        estimatedDurationSeconds,
        actualDurationSeconds: durationSeconds,
      },
    } satisfies SecureExerciseResultInput;

    void persistResult(payload);

    setResult({
      completed,
      completedBlocks: safeCompletedBlocks,
      totalBlocks,
      totalWords,
      totalCharacters,
      durationSeconds,
      estimatedDurationSeconds,
      score,
      successRate: completedPercent,
      intervalMs,
    });
    setPhase("result");
    setIsPaused(false);
  }, [
    blockSize,
    currentBlockIndex,
    elapsedSeconds,
    estimatedDurationSeconds,
    fontSize,
    intervalMs,
    persistResult,
    selectedText,
    safeWordsPerMinute,
    speedMode,
    totalCharacters,
    totalBlocks,
    totalWords,
  ]);

  const handleStart = () => {
    saveLockRef.current = false;
    setSaveStatus("idle");
    setSaveMessage("");
    startedAtRef.current = null;
    setCurrentBlockIndex(0);
    setElapsedSeconds(0);
    setResult(null);
    setIsPaused(false);
    setPhase("ready");
  };

  const handleBeginPlay = () => {
    if (!selectedText || totalBlocks === 0) {
      return;
    }

    saveLockRef.current = false;
    setSaveStatus("idle");
    setSaveMessage("");
    startedAtRef.current = Date.now();
    setCurrentBlockIndex(0);
    setElapsedSeconds(0);
    setResult(null);
    setIsPaused(false);
    setPhase("running");
  };

  const resetFlowToReady = () => {
    saveLockRef.current = true;
    setSaveStatus("idle");
    setSaveMessage("");
    startedAtRef.current = null;
    setCurrentBlockIndex(0);
    setElapsedSeconds(0);
    setResult(null);
    setIsPaused(false);
    setPhase("ready");
  };

  const handleRestart = () => {
    resetFlowToReady();
  };

  const handleFinishEarly = () => {
    finalizeExercise(false);
  };

  const advanceBlock = useCallback(() => {
    if (currentBlockIndex >= totalBlocks - 1) {
      finalizeExercise(true);
      return;
    }

    setCurrentBlockIndex((current) => Math.min(current + 1, totalBlocks - 1));
  }, [currentBlockIndex, finalizeExercise, totalBlocks]);

  useExerciseTimer({
    running: phase === "running" && totalBlocks > 0,
    paused: isPaused,
    delayMs: totalBlocks > 0 ? timerDelayMs : null,
    onTick: advanceBlock,
  });

  useEffect(() => {
    if (phase !== "running" || isPaused) {
      return;
    }

    const timerId = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [isPaused, phase]);

  const textInfo = (
    <div className="grid w-full gap-2 text-xs font-bold text-slate-700 sm:grid-cols-3">
      <span className={`rounded-xl border border-red-100 bg-white/90 px-3 py-2 shadow-sm shadow-red-100/60 ${styles.infoChip}`}>
        Kelime Sayisi: {totalWords}
      </span>
      <span className={`rounded-xl border border-red-100 bg-white/90 px-3 py-2 shadow-sm shadow-red-100/60 ${styles.infoChip}`}>
        Karakter Sayisi: {totalCharacters}
      </span>
      <span className={`rounded-xl border border-red-100 bg-red-50/90 px-3 py-2 text-red-700 shadow-sm shadow-red-100/60 ${styles.infoChipAccent}`}>
        Okuma süresi: {formatDuration(estimatedDurationSeconds)}
      </span>
    </div>
  );

  const footerControls = (
    <div className="grid gap-2 lg:grid-cols-8">
      <label className="flex min-w-0 flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 ${styles.settingsLabel}`}>Kategori</span>
        <select value={resolvedCategory} onChange={(event) => {
          setCategory(event.target.value);
          setTextId("");
          resetFlowToReady();
        }} className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}>
          {availableCategories.map((item) => (
            <option key={item} value={item}>
              {item === ALL_CATEGORIES ? "Tümü" : item}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 ${styles.settingsLabel}`}>Metin</span>
        <select value={resolvedTextId} onChange={(event) => {
          setTextId(event.target.value);
          resetFlowToReady();
        }} className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}>
          {textsByCategory.map((item) => (
            <option key={item.id} value={item.id}>
              {getDisplayTextTitle(item.title)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 ${styles.settingsLabel}`}>Kelime Sayisi</span>
        <select value={blockSize} onChange={(event) => {
          const nextBlockSize = Number(event.target.value);
          if (!Number.isFinite(nextBlockSize)) return;
          setBlockSize(nextBlockSize as BlockSize);
          resetFlowToReady();
        }} className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}>
          {BLOCK_SIZE_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 ${styles.settingsLabel}`}>Hız modu</span>
        <select value={speedMode} onChange={(event) => {
          setSpeedMode(event.target.value as ShadowReadingSpeedMode);
        }} className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}>
          <option value="interval">Atlama hızı</option>
          <option value="wpm">Kelime / Dakika</option>
        </select>
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 ${styles.settingsLabel}`}>Hız</span>
        {speedMode === "interval" ? (
          <select value={intervalInputMs} onChange={(event) => {
            const nextSpeed = Number(event.target.value);
            if (!Number.isFinite(nextSpeed)) return;
            setIntervalInputMs(nextSpeed as JumpSpeedMs);
          }} className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}>
            {JUMP_SPEED_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value} ms
              </option>
            ))}
          </select>
        ) : (
          <input
            type="number"
            min={50}
            max={1000}
            step={1}
            inputMode="numeric"
            value={Number.isFinite(wordsPerMinute) ? wordsPerMinute : ""}
            onChange={(event) => {
              if (event.target.value === "") {
                setWordsPerMinute(Number.NaN);
                return;
              }
              const nextSpeed = Number(event.target.value);
              if (!Number.isFinite(nextSpeed)) return;
              setWordsPerMinute(nextSpeed);
            }}
            onBlur={() => setWordsPerMinute(safeWordsPerMinute)}
            className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}
          />
        )}
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={`text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 ${styles.settingsLabel}`}>Yazı boyutu</span>
        <select value={fontSize} onChange={(event) => {
          setFontSize(Number(event.target.value) as FontSizePx);
          if (isPaused) {
            resetFlowToReady();
          }
        }} className={`${FULLSCREEN_SELECT_CLASS} ${styles.selectOverride}`}>
          {FONT_SIZE_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-2 sm:grid-cols-3 lg:col-span-2">
        {phase === "ready" ? (
          <button type="button" className={`${FULLSCREEN_PRIMARY_BUTTON_CLASS} ${styles.primaryButtonOverride}`} style={FULLSCREEN_TOUCH_STYLE} onClick={handleBeginPlay} disabled={!selectedText || totalBlocks === 0}>
            Başlat
          </button>
        ) : (
          <>
            <button type="button" className={`${FULLSCREEN_PRIMARY_BUTTON_CLASS} ${styles.primaryButtonOverride}`} style={FULLSCREEN_TOUCH_STYLE} onClick={() => setIsPaused((prev) => !prev)}>
              {isPaused ? "Devam Et" : "Duraklat"}
            </button>
            <div className="flex gap-2">
              <button type="button" className={`${FULLSCREEN_SECONDARY_BUTTON_CLASS} ${styles.secondaryButtonOverride}`} style={FULLSCREEN_TOUCH_STYLE} onClick={handleRestart}>
                Yeniden Başlat
              </button>
              <button type="button" className={`${FULLSCREEN_SECONDARY_BUTTON_CLASS} ${styles.secondaryButtonOverride}`} style={FULLSCREEN_TOUCH_STYLE} onClick={handleFinishEarly}>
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
          title="Odaklı Okuma"
          description="Gölgeleme çalışmasıyla aynı ritimde ilerler. Yalnızca etkin kelime grubu görünür, metnin diğer bölümleri gizlenir."
          buttonLabel="Eğitime Başla"
          onStart={handleStart}
        />
      </div>
    );
  }

  if (phase === "ready") {
    return (
      <div className={themeRootClassName}>
        <FullscreenExerciseShell
          title="Odaklı Okuma"
          subtitle="Hazırlık modu"
          stats={[
            { label: "Hız", value: speedLabel, tone: "brand" },
            { label: "Kelime", value: totalWords },
            { label: "Blok", value: totalBlocks },
            { label: "Yazı boyutu", value: `${fontSize}px` },
          ]}
          stageClassName={`fx-slide-up flex min-h-[320px] w-full flex-col items-center justify-center gap-4 rounded-3xl border border-white/80 bg-[linear-gradient(180deg,rgba(255,255,255,0.96)_0%,rgba(255,248,246,0.9)_100%)] px-4 py-5 text-center shadow-[0_14px_42px_rgba(185,28,28,0.10)] backdrop-blur md:min-h-[380px] ${styles.stageOverride}`}
          footer={footerControls}
        >
          {isLoadingTexts ? (
            <div className={`mx-auto flex w-full max-w-2xl flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-5 text-center ${styles.noticeInfo}`}>
              <p className="text-sm font-bold text-slate-900">Metinler yükleniyor...</p>
            </div>
          ) : textLoadError ? (
            <div className={`mx-auto flex w-full max-w-2xl flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-5 text-center ${styles.noticeError}`}>
              <p className="text-sm font-bold text-red-900">{textLoadError}</p>
            </div>
          ) : hasActiveTexts && totalBlocks === 0 ? (
            <p className={`rounded-2xl border border-amber-200 bg-amber-50 p-5 font-bold text-amber-900 ${styles.noticeWarn}`}>
              Çalıştırılacak içerik bulunamadı.
            </p>
          ) : hasActiveTexts ? (
            <>
              <div>
                <p className={`text-[11px] font-semibold uppercase tracking-[0.22em] text-red-700 ${styles.introEyebrow}`}>Hazırlık</p>
                <h2 className={`mt-2 text-2xl font-black tracking-tight text-slate-950 md:text-4xl ${styles.introTitle}`}>Ayarlarını seç, hazır olduğunda başlat.</h2>
                <p className={`mx-auto mt-4 max-w-2xl text-sm leading-6 text-slate-500 md:text-base ${styles.introBody}`}>
                  Odaklı Okuma, Gölgeleme ile aynı hız ve blok mantığını kullanır. Başlat dediğinde yalnızca sıradaki boyalı kelime grubu görünür.
                </p>
              </div>
              <div className="w-full max-w-3xl">{textInfo}</div>
            </>
          ) : (
            <div className={`mx-auto flex w-full max-w-2xl flex-col items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-5 text-center ${styles.noticeWarn}`}>
              <p className="text-sm font-bold text-amber-900">Metin Kütüphanesinde etkin metin bulunamadı.</p>
              {process.env.NODE_ENV !== "production" && textDiagnostics ? (
                <p className="text-xs text-amber-800">
                  Teshis: Supabase {textDiagnostics.supabaseCount}, localStorage {textDiagnostics.localStorageCount}, filtre {textDiagnostics.activeFilter}, kaynak {textDiagnostics.source}
                  {textDiagnostics.error ? `, hata: ${textDiagnostics.error}` : ""}
                </p>
              ) : null}
              <p className="text-sm text-amber-800">
                {isTeacher
                  ? "Blok Okuma, Gölgeleme, Odaklı Okuma ve Anlama Testi için metin ekleyin."
                  : "Bu çalışma için henüz öğretmeniniz tarafından metin eklenmemiş."}
              </p>
              {isTeacher ? (
                <Link
                  href="/ogretmen/icerik-yonetimi/metin-kutuphanesi"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-red-900/25 bg-[var(--brand)] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--brand-strong)]"
                >
                  Metin Ekle
                </Link>
              ) : null}
            </div>
          )}
        </FullscreenExerciseShell>
      </div>
    );
  }

  if (phase === "result" && selectedText && result) {
    return (
      <div className={themeRootClassName}>
        <section className={`idil-card mx-auto w-full max-w-5xl p-4 md:p-6 ${styles.resultCardOverride}`}>
          <h2 className="text-2xl font-bold">Odaklı Okuma Sonucu</h2>
          <p
            role={saveStatus === "error" ? "alert" : "status"}
            aria-live="polite"
            className={`mt-1 text-sm ${saveStatus === "error" ? "text-[var(--bad)]" : `text-[var(--muted)] ${styles.resultMuted}`}`}
          >
            {saveMessage || (result.completed ? "Metin tamamlandi." : "Egzersiz erken bitirildi.")}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            <article className={`rounded-2xl border border-red-100 bg-red-50 p-4 text-center ${styles.resultStatTile}`}>
              <p className={`text-xs uppercase tracking-[0.1em] text-slate-500 ${styles.resultStatLabel}`}>Puan</p>
              <p className="mt-2 text-3xl font-extrabold text-[var(--brand)]">{result.score}</p>
            </article>
            <article className={`rounded-2xl border border-red-100 bg-red-50 p-4 text-center ${styles.resultStatTile}`}>
              <p className={`text-xs uppercase tracking-[0.1em] text-slate-500 ${styles.resultStatLabel}`}>Başarı</p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900">{result.successRate}%</p>
            </article>
            <article className={`rounded-2xl border border-red-100 bg-red-50 p-4 text-center ${styles.resultStatTile}`}>
              <p className={`text-xs uppercase tracking-[0.1em] text-slate-500 ${styles.resultStatLabel}`}>Blok</p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900">{result.completedBlocks}/{result.totalBlocks}</p>
            </article>
            <article className={`rounded-2xl border border-red-100 bg-red-50 p-4 text-center ${styles.resultStatTile}`}>
              <p className={`text-xs uppercase tracking-[0.1em] text-slate-500 ${styles.resultStatLabel}`}>Süre</p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900">{formatDuration(result.durationSeconds)}</p>
            </article>
          </div>

          <div className={`mt-6 rounded-2xl border border-red-100 bg-white p-4 text-sm ${styles.resultDetailCard}`}>
            <p><strong>Metin:</strong> {selectedText.title}</p>
            <p className="mt-1"><strong>Kategori:</strong> {selectedText.category}</p>
            <p className="mt-1"><strong>Toplam Kelime:</strong> {result.totalWords}</p>
            <p className="mt-1"><strong>Karakter Sayisi:</strong> {result.totalCharacters}</p>
            <p className="mt-1"><strong>Blok Sayisi:</strong> {result.totalBlocks}</p>
            <p className="mt-1"><strong>Kelime / Blok:</strong> {blockSize}</p>
            <p className="mt-1"><strong>Hız modu:</strong> {speedMode === "interval" ? "Atlama hızı" : "Okuma hızı"}</p>
            <p className="mt-1"><strong>Aralık:</strong> {result.intervalMs} ms</p>
            {speedMode === "wpm" ? <p className="mt-1"><strong>Kelime / Dakika:</strong> {safeWordsPerMinute}</p> : null}
            <p className="mt-1"><strong>Tahmini Süre:</strong> {formatDuration(result.estimatedDurationSeconds)}</p>
            <p className="mt-1"><strong>Yazı boyutu:</strong> {fontSize}px</p>
            <p className="mt-1"><strong>Tamamlandı:</strong> {result.completed ? "Evet" : "Hayır"}</p>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button type="button" className={ACTION_BUTTON_CLASS} style={TOUCH_STYLE} onClick={handleRestart}>
              Yeniden Başlat
            </button>
            <button
              type="button"
              className={ACTION_BUTTON_CLASS}
              style={TOUCH_STYLE}
              onClick={() =>
                router.push(
                  `/sonuc?exerciseType=focused-reading&correct=0&wrong=0&successRate=${result.successRate}&score=${result.score}`,
                )
              }
            >
              Ortak sonuç ekranı
            </button>
          </div>

          <div className="mt-4 flex justify-end">
            <ExerciseNavigationControls />
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={themeRootClassName}>
      <FullscreenExerciseShell
        title="Odaklı Okuma"
        subtitle={selectedText?.title ?? "Tam ekran çalışma modu"}
        stats={[
          { label: "Blok", value: `${completedBlocks}/${totalBlocks}` },
          { label: "Süre", value: formatDuration(elapsedSeconds) },
          { label: "Hız", value: speedLabel, tone: "brand" },
          { label: "Okuma", value: formatDuration(estimatedDurationSeconds) },
        ]}
        finishButton={
          <button type="button" onClick={handleFinishEarly} className={`min-h-[44px] rounded-full border border-red-200 bg-white/95 px-4 text-sm font-bold text-red-700 shadow-sm shadow-red-100/70 transition duration-200 hover:-translate-y-0.5 hover:bg-red-50 hover:shadow-md ${styles.secondaryButtonOverride}`} style={FULLSCREEN_TOUCH_STYLE}>
            Bitir
          </button>
        }
        stageClassName={`fx-slide-up flex min-h-[430px] w-full flex-col items-center justify-center rounded-3xl border border-white/80 bg-[linear-gradient(180deg,rgba(255,255,255,0.96)_0%,rgba(255,248,246,0.9)_100%)] px-3 py-3 text-center shadow-[0_14px_42px_rgba(185,28,28,0.10)] backdrop-blur md:min-h-[500px] md:px-5 md:py-4 ${styles.stageOverride}`}
        footer={footerControls}
      >
        <div className="fx-fade-in flex w-full max-w-6xl flex-col gap-4 text-left">
          <div className="w-full max-w-3xl self-center">{textInfo}</div>

          <div className={`flex min-h-[320px] w-full flex-col rounded-[26px] border border-red-100 bg-white px-4 py-3 shadow-[0_18px_48px_rgba(185,28,28,0.10)] md:min-h-[380px] md:px-6 md:py-4 ${styles.runningPanel}`}>
            <p className={`mb-3 text-center text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 ${styles.runningLabel}`}>Odaklı okuma grubu</p>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden text-center">
              <span
                key={currentBlockIndex}
                className={`fx-pulse-soft inline-flex max-w-full items-center justify-center rounded-3xl bg-red-200/95 px-6 py-4 text-center font-black leading-tight text-red-950 shadow-[0_0_0_1px_rgba(220,38,38,0.24),0_22px_60px_rgba(185,28,28,0.14)] transition duration-200 [overflow-wrap:anywhere] [word-break:break-word] md:px-10 md:py-6 ${styles.runningBlock}`}
                style={{ fontSize: `${fontSize}px` }}
              >
                {activeBlock}
              </span>
            </div>

            <div className="mt-4">
              <div className={`mb-2 flex items-center justify-between gap-3 text-sm font-bold text-slate-700 ${styles.progressText}`}>
                <span>{progressPercent}% tamamlandi</span>
                <span>{completedBlocks}/{totalBlocks}</span>
              </div>
              <div className={`h-3 overflow-hidden rounded-full bg-slate-200/90 shadow-inner ${styles.progressTrack}`}>
                <div
                  className="h-full rounded-full bg-[linear-gradient(90deg,#ef4444_0%,#dc2626_55%,#991b1b_100%)] transition-all duration-300 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {isPaused ? (
            <p className={`text-center text-sm font-semibold text-red-700 ${styles.pausedText}`}>Duraklatıldı. Devam et ile kaldığın yerden sürdür.</p>
          ) : null}
        </div>
      </FullscreenExerciseShell>
    </div>
  );
}

export default FocusedReadingExerciseClient;
