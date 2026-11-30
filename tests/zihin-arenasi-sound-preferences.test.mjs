import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_ARENA_SOUND_PREFERENCES, normalizeArenaSoundPreferences, parseArenaSoundPreferences } from "../src/lib/zihin-arenasi/sound-preferences.ts";

test("sound preferences restore defaults for missing and invalid local data", () => {
  assert.deepEqual(parseArenaSoundPreferences(null), DEFAULT_ARENA_SOUND_PREFERENCES);
  assert.deepEqual(parseArenaSoundPreferences("invalid"), DEFAULT_ARENA_SOUND_PREFERENCES);
});

test("sound sliders are clamped while boolean preferences are preserved", () => {
  assert.deepEqual(normalizeArenaSoundPreferences({ master: 1.4, effects: -2, ambience: true, reducedMotion: true }), {
    master: 1, effects: 0, ambience: true, reducedMotion: true,
  });
});
