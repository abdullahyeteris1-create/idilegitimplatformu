import type { Metadata } from "next";
import { ResultSummaryClient } from "@/components/results/ResultSummaryClient";
import type { ExerciseType } from "@/lib/results/types";

export const metadata: Metadata = {
  title: "Sonuçlarım | İDİL Hızlı Okuma",
  description: "Tüm çalışma sonuçlarını görüntüle ve filtrele.",
};

type ResultPageProps = {
  searchParams: Promise<{
    correct?: string;
    wrong?: string;
    percent?: string;
    successRate?: string;
    score?: string;
    exerciseType?: string;
    fromEducationProgram?: string;
  }>;
};

function parseOptionalNumber(value: string | undefined): number | undefined {
  if (value === undefined) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseExerciseType(value: string | undefined): ExerciseType | undefined {
  if (
    value === "tachistoscope" ||
    value === "similar-words" ||
    value === "block-reading" ||
    value === "shadow-reading" ||
    value === "focused-reading" ||
    value === "two-side-focus" ||
    value === "attention-maze" ||
    value === "memory-game" ||
    value === "word-finding" ||
    value === "eye-muscle" ||
    value === "reading-comprehension" ||
    value === "letter-number-counting-focus" ||
    value === "card-matching" ||
    value === "visual-puzzle" ||
    value === "parca-dedektifi" ||
    value === "eye-brain" ||
    value === "growing-shapes-hexagon" ||
    value === "word-guess" ||
    value === "catch-same" ||
    value === "hangman" ||
    value === "reading-speed-test"
    || value === "thirteen-point-emoji-tracking"
    || value === "mental-arithmetic-target-total"
    || value === "mental-arithmetic-chain"
    || value === "mental-arithmetic-market"
    || value === "mental-arithmetic-vault"
  ) {
    return value;
  }

  return undefined;
}

export default async function ResultPage({ searchParams }: ResultPageProps) {
  const params = await searchParams;
  const correct = parseOptionalNumber(params.correct);
  const wrong = parseOptionalNumber(params.wrong);
  const successRate = parseOptionalNumber(params.successRate ?? params.percent);
  const score = parseOptionalNumber(params.score);
  const exerciseType = parseExerciseType(params.exerciseType);
  const fromEducationProgram = params.fromEducationProgram === "1";

  return (
    <ResultSummaryClient
      correct={correct}
      wrong={wrong}
      successRate={successRate}
      score={score}
      exerciseType={exerciseType}
      fromEducationProgram={fromEducationProgram}
    />
  );
}

