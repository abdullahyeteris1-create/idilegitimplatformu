export type ExerciseType =
  | "tachistoscope"
  | "similar-words"
  | "block-reading"
  | "shadow-reading"
  | "focused-reading"
  | "two-side-focus"
  | "word-race"
  | "attention-maze"
  | "memory-game"
  | "word-finding"
  | "eye-muscle"
  | "reading-comprehension"
  | "letter-number-counting-focus"
  | "card-matching"
  | "visual-puzzle"
  | "parca-dedektifi"
  | "dikkat-dedektifi"
  | "eye-brain"
  | "word-guess"
  | "catch-same"
  | "hangman"
  | "grouping-reading"
    | "eye-columns"
  | "square-vision"
  | "color-match"
  | "reading-speed-test"
  | "one-minute-oral-reading"
  | "listen-then-read"
  | "hecele-dinle-oku"
  | "emotional-reading"
  | "thirteen-point-emoji-tracking"
  | "growing-shapes-hexagon"
  | "kayip-nesne"
  | "saray-dedektifi"
  | "anlik-goruntu"
  | "mental-arithmetic-target-total"
  | "mental-arithmetic-chain"
  | "mental-arithmetic-market"
  | "mental-arithmetic-vault";

export type ExerciseResult = {
  id: string;
  studentId: string;
  studentName: string;
  username?: string;
  exerciseType: ExerciseType;
  exerciseTitle: string;
  date: string;
  createdAt?: string;
  durationSeconds: number;
  correctCount: number;
  wrongCount: number;
  score: number;
  successRate: number;
  submissionKey?: string;
  programTaskId?: string | null;
  details?: Record<string, unknown>;
};

export type ExerciseResultInput = Omit<ExerciseResult, "id" | "date"> & {
  id?: string;
  date?: string;
};


