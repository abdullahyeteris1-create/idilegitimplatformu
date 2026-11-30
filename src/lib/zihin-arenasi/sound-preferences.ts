export const ARENA_SOUND_STORAGE_KEY = "zihin-arenasi.sound.v1";

export type ArenaSoundPreferences = {
  master: number;
  effects: number;
  ambience: boolean;
  reducedMotion: boolean;
};

export const DEFAULT_ARENA_SOUND_PREFERENCES: ArenaSoundPreferences = {
  master: 0.52,
  effects: 0.72,
  ambience: false,
  reducedMotion: false,
};

export function normalizeArenaSoundPreferences(value: unknown): ArenaSoundPreferences {
  if (!value || typeof value !== "object") return { ...DEFAULT_ARENA_SOUND_PREFERENCES };
  const candidate = value as Partial<ArenaSoundPreferences>;
  const volume = (entry: unknown, fallback: number) => typeof entry === "number" && Number.isFinite(entry)
    ? Math.max(0, Math.min(1, entry)) : fallback;
  return {
    master: volume(candidate.master, DEFAULT_ARENA_SOUND_PREFERENCES.master),
    effects: volume(candidate.effects, DEFAULT_ARENA_SOUND_PREFERENCES.effects),
    ambience: typeof candidate.ambience === "boolean" ? candidate.ambience : DEFAULT_ARENA_SOUND_PREFERENCES.ambience,
    reducedMotion: typeof candidate.reducedMotion === "boolean" ? candidate.reducedMotion : DEFAULT_ARENA_SOUND_PREFERENCES.reducedMotion,
  };
}

export function parseArenaSoundPreferences(value: string | null): ArenaSoundPreferences {
  if (!value) return { ...DEFAULT_ARENA_SOUND_PREFERENCES };
  try { return normalizeArenaSoundPreferences(JSON.parse(value)); }
  catch { return { ...DEFAULT_ARENA_SOUND_PREFERENCES }; }
}
