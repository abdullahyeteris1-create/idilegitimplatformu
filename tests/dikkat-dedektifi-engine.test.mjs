import assert from "node:assert/strict";
import test from "node:test";
import { defaults } from "../src/dikkat-dedektifi/game/difficulty/index.ts";
import { generateBoard } from "../src/dikkat-dedektifi/game/generators/board.ts";
import { initialState, reducer } from "../src/dikkat-dedektifi/game/engine/state.ts";

const modes = ["count", "mark", "odd", "double", "memory"];
test("Dikkat Dedektifi generates deterministic target boards for all five modes", () => {
  for (const mode of modes) {
    for (let seedNumber = 0; seedNumber < 100; seedNumber += 1) {
      const settings = { ...defaults, mode, category: "mixed", memoryAdvanced: true };
      const seed = `integration-${mode}-${seedNumber}`;
      const first = generateBoard(settings, 10, 20, 14, seed);
      const second = generateBoard(settings, 10, 20, 14, seed);
      assert.deepEqual(second, first, `${mode} seed ${seedNumber} should repeat`);
      for (let targetIndex = 0; targetIndex < first.counts.length; targetIndex += 1) {
        assert.equal(first.cells.filter((cell) => cell.target === targetIndex + 1).length, first.counts[targetIndex]);
      }
      assert.equal(first.cells.length, first.columns * first.rows);
      if (mode === "odd") assert.equal(first.counts.length, 1);
      if (mode === "double") assert.equal(first.counts.length, 2);
    }
  }
});

test("Dikkat Dedektifi exit saves no incomplete round", () => {
  const started = reducer(initialState(defaults), { type: "START", settings: defaults, id: "exit-preview" });
  const ended = reducer(started, { type: "END" });
  assert.equal(ended.phase, "gameResult");
  assert.deepEqual(ended.records, []);
  assert.equal(ended.sessionId, "exit-preview");
});
