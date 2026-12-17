import type { ExerciseResult, ExerciseResultInput, ExerciseType } from "@/lib/results/types";
import { getCurrentUser } from "@/lib/auth/auth";

const STORAGE_KEY = "idil-exercise-results";

type ResultIdentity = {
  studentId?: string;
  studentName?: string;
  username?: string;
};

type ResultCacheEntry = {
  results: ExerciseResult[];
  cachedAt: number;
};

const STUDENT_RESULTS_CACHE_TTL_MS = 60_000;
const studentResultsRemoteCache = new Map<string, ResultCacheEntry>();

function hasWindow(): boolean {
  return typeof window !== "undefined";
}

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

function readResults(): ExerciseResult[] {
  if (!hasWindow()) {
    return [];
  }

  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw) as ExerciseResult[];
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter((item) => item && typeof item.id === "string");
  } catch {
    return [];
  }
}

function writeResults(results: ExerciseResult[]): void {
  if (!hasWindow()) {
    return;
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(results));
}

function normalizeLookup(value: string | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    return "";
  }

  return trimmed
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/İ/g, "i")
    .replace(/[^a-z0-9]/g, "");
}

function buildIdentityCacheKey(identity: ResultIdentity): string {
  const idPart = normalizeLookup(identity.studentId);
  if (idPart) {
    return `id:${idPart}`;
  }

  const usernamePart = normalizeLookup(identity.username);
  if (usernamePart) {
    return `username:${usernamePart}`;
  }

  return `name:${normalizeLookup(identity.studentName)}`;
}

function isUuid(value: string | undefined): boolean {
  if (!value) {
    return false;
  }

  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function filterResultsByIdentity(results: ExerciseResult[], identity: ResultIdentity): ExerciseResult[] {
  if (isUuid(identity.studentId)) {
    return results.filter((result) => result.studentId === identity.studentId);
  }

  const normalizedUsername = normalizeLookup(identity.username);
  if (normalizedUsername) {
    return results.filter((result) => normalizeLookup(result.username) === normalizedUsername);
  }

  const normalizedStudentName = normalizeLookup(identity.studentName);
  if (!normalizedStudentName) {
    return [];
  }

  return results.filter((result) => normalizeLookup(result.studentName) === normalizedStudentName);
}

function getResultIdentityDefaults(): { studentId?: string; studentName?: string; username?: string } {
  const currentUser = getCurrentUser();

  if (currentUser?.role !== "student") {
    return {};
  }

  return {
    studentId: currentUser.studentId,
    studentName: currentUser.studentName,
    username: currentUser.username,
  };
}

function mapSupabaseRowToResult(row: Record<string, unknown>): ExerciseResult {
  const completedAt = String(row.completed_at ?? row.date ?? new Date().toISOString());
  const createdAt = typeof row.created_at === "string" ? row.created_at : undefined;
  const programTaskId = typeof row.program_task_id === "string" ? row.program_task_id : null;

  return {
    id: String(row.id ?? generateId()),
    studentId: String(row.student_id ?? row.studentId ?? "no-student"),
    studentName: String(row.student_name ?? row.studentName ?? "Bilinmeyen Ogrenci"),
    username: typeof row.username === "string" ? row.username : undefined,
    exerciseType: String(row.exercise_type ?? row.exerciseType ?? "tachistoscope") as ExerciseType,
    exerciseTitle: String(row.exercise_title ?? row.exerciseTitle ?? "Egzersiz"),
    date: completedAt,
    createdAt,
    durationSeconds: Number(row.duration_seconds ?? row.durationSeconds ?? 0),
    correctCount: Number(row.correct_count ?? row.correctCount ?? 0),
    wrongCount: Number(row.wrong_count ?? row.wrongCount ?? 0),
    score: Number(row.score ?? 0),
    successRate: Number(row.success_rate ?? row.successRate ?? 0),
    programTaskId,
    details: typeof row.details === "object" && row.details !== null ? (row.details as Record<string, unknown>) : undefined,
  };
}

async function insertResultToSupabase(result: ExerciseResult): Promise<ExerciseResult | null> {
  const body = {
    exerciseType: result.exerciseType,
    exerciseTitle: result.exerciseTitle,
    score: result.score,
    successRate: result.successRate,
    correctCount: result.correctCount,
    wrongCount: result.wrongCount,
    durationSeconds: result.durationSeconds,
    completedAt: result.date,
    submissionKey: `legacy-${result.id}`.slice(0, 160),
    ...(result.details ? { details: result.details } : {}),
  };
  try {
    const response = await fetch("/api/student/results", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      console.error("Secure exercise result save failed", { status: response.status, exerciseType: result.exerciseType });
      return null;
    }
    const payload = await response.json() as { result?: Record<string, unknown> };
    if (!payload.result) return null;
    const persisted = mapSupabaseRowToResult(payload.result);
    return { ...persisted, studentName: result.studentName, username: result.username };
  } catch {
    console.error("Secure exercise result save failed", { exerciseType: result.exerciseType });
    return null;
  }
}

function getAssignmentItemIdFromUrl(): string | null {
  if (!hasWindow()) {
    return null;
  }

  const value = new URLSearchParams(window.location.search).get("assignmentItemId");
  return value?.trim() || null;
}

async function completeAssignmentItemIfNeeded(result: ExerciseResult): Promise<void> {
  const assignmentItemId = getAssignmentItemIdFromUrl();
  if (!assignmentItemId) {
    return;
  }

  try {
    await fetch(`/api/student/assignment-items/${encodeURIComponent(assignmentItemId)}/complete`, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        resultId: result.id,
      }),
    });
  } catch {
    // Sonuc kaydi bozulmadan devam eder.
  }
}

async function fetchResultsFromSupabase(identity?: ResultIdentity): Promise<ExerciseResult[] | null> {
  const currentUser = getCurrentUser();
  const studentSession = currentUser?.role === "student";
  const path = studentSession
    ? "/api/student/results"
    : identity && typeof identity.studentId === "string" && isUuid(identity.studentId)
      ? `/api/admin/results?studentId=${encodeURIComponent(identity.studentId)}`
      : "/api/admin/results";
  try {
    const response = await fetch(path, { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) return null;
    const payload = await response.json() as { results?: Record<string, unknown>[] };
    if (!Array.isArray(payload.results)) return null;
    const mapped = payload.results.map((row) => mapSupabaseRowToResult(row));
    if (studentSession) return filterResultsByIdentity(mapped, {
      studentId: currentUser.studentId,
      username: currentUser.username,
      studentName: currentUser.studentName,
    });
    return identity ? filterResultsByIdentity(mapped, identity) : mapped;
  } catch {
    return null;
  }
}

export function saveExerciseResult(result: ExerciseResultInput): ExerciseResult {
  console.log("saveExerciseResult called", result);

  const identityDefaults = getResultIdentityDefaults();
  const nextResult: ExerciseResult = {
    ...result,
    studentId: identityDefaults.studentId ?? result.studentId,
    studentName: identityDefaults.studentName ?? result.studentName,
    username: identityDefaults.username ?? result.username,
    id: result.id ?? generateId(),
    date: result.date ?? new Date().toISOString(),
  };

  console.log("[Exercise Complete] saving result", {
    exerciseType: nextResult.exerciseType,
    exerciseTitle: nextResult.exerciseTitle,
    score: nextResult.score,
    successRate: nextResult.successRate,
  });

  const current = readResults();
  writeResults([nextResult, ...current]);
  console.log("Exercise result saved locally");
  void insertResultToSupabase(nextResult).then((savedResult) => {
    if (!savedResult) return;
    const currentResults = readResults();
    writeResults([savedResult, ...currentResults.filter((item) => item.id !== savedResult.id && item.id !== nextResult.id)]);
    void completeAssignmentItemIfNeeded(savedResult);
  });

  return nextResult;
}

export function getExerciseResults(): ExerciseResult[] {
  return readResults();
}

export function getExerciseResultsByStudent(studentId: string): ExerciseResult[] {
  return readResults().filter((result) => result.studentId === studentId);
}

export function getExerciseResultsByUsername(username: string): ExerciseResult[] {
  const normalizedUsername = normalizeLookup(username);
  if (!normalizedUsername) {
    return [];
  }

  return readResults().filter((result) => normalizeLookup(result.username) === normalizedUsername);
}

export async function getExerciseResultsWithRemote(): Promise<ExerciseResult[]> {
  const remoteResults = await fetchResultsFromSupabase();

  if (remoteResults) {
    writeResults(remoteResults);
    return remoteResults;
  }

  return getExerciseResults();
}

export function getExerciseResultsForCurrentUser(): ExerciseResult[] {
  const currentUser = getCurrentUser();

  if (currentUser?.role !== "student") {
    return getExerciseResults();
  }

  return filterResultsByIdentity(readResults(), {
    studentId: currentUser.studentId,
    studentName: currentUser.studentName,
    username: currentUser.username,
  });
}

export async function getExerciseResultsForCurrentUserWithRemote(): Promise<ExerciseResult[]> {
  const currentUser = getCurrentUser();

  if (currentUser?.role !== "student") {
    return getExerciseResultsWithRemote();
  }

  const identity: ResultIdentity = {
    studentId: currentUser.studentId,
    studentName: currentUser.studentName,
    username: currentUser.username,
  };

  const remoteResults = await fetchResultsFromSupabase(identity);

  if (remoteResults) {
    const filteredRemoteResults = filterResultsByIdentity(remoteResults, identity);
    writeResults(filteredRemoteResults);
    return filteredRemoteResults;
  }

  return filterResultsByIdentity(readResults(), identity);
}

export function getResultsByStudent(studentId: string, studentName?: string, username?: string): ExerciseResult[] {
  return filterResultsByIdentity(readResults(), { studentId, studentName, username });
}

export async function getResultsByStudentWithRemote(
  studentId: string,
  studentName?: string,
  username?: string,
): Promise<ExerciseResult[]> {
  const identity: ResultIdentity = { studentId, studentName, username };
  const cacheKey = buildIdentityCacheKey(identity);

  if (cacheKey) {
    const cached = studentResultsRemoteCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < STUDENT_RESULTS_CACHE_TTL_MS) {
      return cached.results;
    }
  }

  const remoteResults = await fetchResultsFromSupabase(identity);
  const isOtherStudent = getCurrentUser()?.role === "student" && getCurrentUser()?.studentId !== studentId;
  const nextResults = remoteResults
    ? filterResultsByIdentity(remoteResults, identity)
    : isOtherStudent
      ? []
      : getResultsByStudent(studentId, studentName, username);

  if (cacheKey) {
    studentResultsRemoteCache.set(cacheKey, {
      results: nextResults,
      cachedAt: Date.now(),
    });
  }

  return nextResults;
}

export function getResultsByExercise(exerciseType: ExerciseType): ExerciseResult[] {
  return readResults().filter((result) => result.exerciseType === exerciseType);
}

export function getLatestResultByExercise(exerciseType: ExerciseType): ExerciseResult | null {
  const results = getResultsByExercise(exerciseType);
  return results[0] ?? null;
}

export function getLatestResultByStudentAndExercise(
  studentId: string,
  exerciseType: ExerciseType,
  studentName?: string,
  username?: string,
): ExerciseResult | null {
  const results = getResultsByStudent(studentId, studentName, username).filter((result) => result.exerciseType === exerciseType);
  return results[0] ?? null;
}

export function clearExerciseResults(): void {
  if (!hasWindow()) {
    return;
  }

  localStorage.removeItem(STORAGE_KEY);
}
