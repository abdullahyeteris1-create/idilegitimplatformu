import { shuffle } from "./words";

export const ARENA_MODES = {
  word: { label: "Hedef Kelime", description: "Görünen kelimeyi bul ve üssüne taşı." },
  memory: { label: "Hafıza Avı", description: "Listeyi hatırla ve kelimeleri istediğin sırada teslim et." },
  sequence: { label: "Sıralı Hafıza", description: "Kelimeleri gösterildikleri sırayla teslim et." },
  attention: { label: "Dikkat Tuzağı", description: "Benzer sayı ve harf dizileri arasındaki tam eşleşmeyi bul." },
} as const;

export const ARENA_DIFFICULTIES = { easy: "Kolay", medium: "Orta", hard: "Zor" } as const;
export type ArenaMode = keyof typeof ARENA_MODES;
export type ArenaDifficulty = keyof typeof ARENA_DIFFICULTIES;
export type ArenaSettings = { mode: ArenaMode; difficulty: ArenaDifficulty };
export const DEFAULT_ARENA_SETTINGS: ArenaSettings = { mode: "word", difficulty: "medium" };

export const DIFFICULTY_RULES = {
  easy: { memoryCount: 3, sequenceCount: 3, revealMs: 10000, codeLength: 3, closeDecoys: 3, similarDecoyChance: 0.35 },
  medium: { memoryCount: 5, sequenceCount: 4, revealMs: 8000, codeLength: 4, closeDecoys: 5, similarDecoyChance: 0.65 },
  hard: { memoryCount: 7, sequenceCount: 6, revealMs: 6000, codeLength: 6, closeDecoys: 7, similarDecoyChance: 0.9 },
} as const;

export type MemoryTask = {
  id: number;
  words: string[];
  delivered: string[];
  recent: string[];
  revealUntil: number;
};

export type TaskView = {
  id: number;
  done: number;
  total: number;
  revealSeconds: number;
  words?: readonly string[];
};

export function validArenaSettings(mode: unknown, difficulty: unknown): ArenaSettings | undefined {
  if (typeof mode !== "string" || typeof difficulty !== "string"
    || !Object.hasOwn(ARENA_MODES, mode) || !Object.hasOwn(ARENA_DIFFICULTIES, difficulty)) return;
  return { mode: mode as ArenaMode, difficulty: difficulty as ArenaDifficulty };
}

export function isMemoryMode(mode: ArenaMode) {
  return mode === "memory" || mode === "sequence";
}

export function makeMemoryTask(settings: ArenaSettings, previous: MemoryTask | undefined, byDistance: string[], elapsedMs: number, random: () => number): MemoryTask {
  const rule = DIFFICULTY_RULES[settings.difficulty];
  const count = settings.mode === "sequence" ? rule.sequenceCount : rule.memoryCount;
  const lastWords = new Set(previous?.words);
  const recent = new Set(previous?.recent);
  const priority = (word: string) => lastWords.has(word) ? 2 : recent.has(word) ? 1 : 0;
  const buckets = [[], [], [], []] as string[][];
  byDistance.forEach((word, index) => buckets[Math.floor(index * buckets.length / byDistance.length)].push(word));
  const ranked = buckets.map((bucket) => shuffle(bucket, random).sort((a, b) => priority(a) - priority(b)));
  const words: string[] = [];
  // Match distance bands across players at the same difficulty.
  for (let index = 0; index < count; index++) {
    const word = ranked[index % ranked.length].shift() ?? ranked.find((bucket) => bucket.length)?.shift();
    if (word === undefined) break;
    words.push(word);
  }
  return {
    id: (previous?.id ?? 0) + 1,
    words: shuffle(words, random),
    delivered: [],
    recent: [...new Set([...previous?.words ?? [], ...previous?.recent ?? []])].slice(0, 16),
    revealUntil: elapsedMs + rule.revealMs,
  };
}

export function acceptsMemoryDelivery(mode: ArenaMode, task: MemoryTask, word: string) {
  return mode === "sequence"
    ? word === task.words[task.delivered.length]
    : task.words.includes(word) && !task.delivered.includes(word);
}

export function viewMemoryTask(task: MemoryTask | undefined, elapsedMs: number, playing: boolean): TaskView | undefined {
  if (!task) return;
  const revealSeconds = playing ? Math.max(0, Math.ceil((task.revealUntil - elapsedMs) / 1000)) : 0;
  return {
    id: task.id, done: task.delivered.length, total: task.words.length, revealSeconds,
    ...(revealSeconds ? { words: task.words } : {}),
  };
}

const DIGITS = "0123456789";
const LETTERS = "ABCDEFGHİKLMNOPRSTUVYZ";
const lookalikes: Readonly<Record<string, string>> = {
  "0": "O", "1": "İ", "2": "Z", "3": "8", "4": "A", "5": "S", "6": "9", "7": "T", "8": "B", "9": "6",
  A: "4", B: "8", O: "0", S: "5", T: "7", Z: "2", İ: "1",
};

export function makeAttentionTarget(length: number, excluded: ReadonlySet<string>, random: () => number) {
  for (let attempt = 0; attempt < 64; attempt++) {
    const alphabet = random() < 0.5 ? DIGITS : LETTERS;
    const target = Array.from({ length }, () => alphabet[Math.floor(random() * alphabet.length)]).join("");
    if (new Set(target).size > 1 && !excluded.has(target)) return target;
  }
  for (let number = 12; number < 10 ** length; number++) {
    const target = String(number).padStart(length, "0");
    if (!excluded.has(target)) return target;
  }
  throw new Error("Dikkat Tuzağı hedef havuzu tükendi.");
}

export function attentionDecoys(target: string, wide = false): string[] {
  const variants = new Set<string>();
  const chars = [...target];
  for (let index = 0; index < chars.length; index++) {
    for (let other = index + 1; other < chars.length; other++) {
      const swapped = [...chars];
      [swapped[index], swapped[other]] = [swapped[other], swapped[index]];
      variants.add(swapped.join(""));
    }
    const char = chars[index];
    const alphabet = DIGITS.includes(char) ? DIGITS : LETTERS;
    const offset = alphabet.indexOf(char);
    const replacements = wide ? alphabet : [lookalikes[char] ?? "", alphabet[(offset + 1) % alphabet.length], alphabet[(offset + alphabet.length - 1) % alphabet.length]];
    for (const replacement of replacements) {
      if (replacement) variants.add(chars.slice(0, index).join("") + replacement + chars.slice(index + 1).join(""));
    }
  }
  variants.delete(target);
  return [...variants];
}

export function deliveryAccuracy(correct: number, wrong: number) {
  return correct + wrong ? Math.round(100 * correct / (correct + wrong)) : 0;
}
