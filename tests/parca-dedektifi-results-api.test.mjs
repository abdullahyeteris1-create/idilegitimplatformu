import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const ROUTE_PATH = "src/app/api/student/results/route.ts";
const GAME_PATH = "src/app/egzersizler/parca-dedektifi/ParcaDedektifiGame.tsx";

async function read(relativePath) {
  return readFile(new URL(`../${relativePath}`, import.meta.url), "utf8");
}

test("Parça Dedektifi sonuç alanları result API allowlist şemasında tanımlıdır", async () => {
  const route = await read(ROUTE_PATH);
  const start = route.indexOf('"parca-dedektifi": {');
  assert.ok(start >= 0, "Parça Dedektifi DETAILS schema must be present");
  const end = route.indexOf("\n  },", start);
  assert.ok(end > start);
  const schema = route.slice(start, end);

  for (const field of [
    "puzzleType",
    "imageId",
    "imageTitle",
    "category",
    "pieceCount",
    "moveCount",
    "hintCount",
    "referenceViewCount",
    "completedPercent",
  ]) {
    assert.match(schema, new RegExp(`\\b${field}:`), `${field} must be accepted`);
  }

  assert.match(schema, /puzzleType: \{ type: "string", values: \["swap", "rotate", "slide"\] \}/);
  assert.match(schema, /pieceCount: \{ type: "integer", min: 4, max: 400 \}/);
});

test("oyun bileşeninin result payload alanları API şemasıyla eşleşir", async () => {
  const game = await read(GAME_PATH);
  const route = await read(ROUTE_PATH);
  const detailBlockStart = game.indexOf("details: {");
  assert.ok(detailBlockStart >= 0);
  const detailBlockEnd = game.indexOf("\n            },", detailBlockStart);
  const detailBlock = game.slice(detailBlockStart, detailBlockEnd);

  for (const field of [
    "puzzleType",
    "imageId",
    "imageTitle",
    "category",
    "pieceCount",
    "moveCount",
    "hintCount",
    "referenceViewCount",
    "completedPercent",
  ]) {
    assert.match(detailBlock, new RegExp(`\\b${field}:`));
    assert.match(route, new RegExp(`\\b${field}:`));
  }
});
