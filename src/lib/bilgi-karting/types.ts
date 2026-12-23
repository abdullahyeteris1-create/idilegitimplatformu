export type BilgiKartingPhase = "lobby" | "race" | "results" | "closed";

export type BilgiKartingQuestionView = {
  id: number;
  type: "Easy" | "Medium" | "Hard";
  category: string;
  question: string;
  options: [string, string, string, string];
};

export type BilgiKartingAnswerView = {
  questionIndex: number;
  selected: number | null;
  correct: boolean;
  points: number;
  speedBonus: number;
  elapsedMs: number;
  timedOut: boolean;
};

export type BilgiKartingPlayerView = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  isSelf: boolean;
  isReady: boolean;
  answeredCurrentQuestion: boolean;
  answer: BilgiKartingAnswerView | null;
  correctCount: number;
  totalScore: number;
  totalAnswerMs: number;
  position: number;
};

export type BilgiKartingSnapshot = {
  roomId: string;
  roomCode: string;
  phase: BilgiKartingPhase;
  isHost: boolean;
  questionIndex: number;
  questionStartedAt: number;
  secondsLeft: number;
  questions: BilgiKartingQuestionView[];
  players: BilgiKartingPlayerView[];
};
