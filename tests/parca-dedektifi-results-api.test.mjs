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

test("Parça Dedektifi sonuçları istemci kimliği yerine imzalı oturumun öğrencisine yazılır", async () => {
  const route = await read(ROUTE_PATH);
  const repository = await read("src/lib/results/secureResultRepository.ts");

  assert.match(route, /verifyStudentAccess\(request\)/);
  assert.match(route, /studentId:\s*access\.studentId/);
  assert.match(route, /const FORBIDDEN_BODY_KEYS = new Set\(\[[^\]]*"studentid"[^\]]*"student_id"/s);
  assert.match(route, /keys\.some\(\(key\) => FORBIDDEN_BODY_KEYS\.has\(key\.trim\(\)\.toLowerCase\(\)\)\)/);
  assert.match(route, /\.eq\("student_id", access\.studentId\)/);
  assert.match(repository, /\.insert\(\{/);
  assert.doesNotMatch(repository, /\.update\(|\.upsert\(|\.delete\(/);
});

test("öğrenci sonuç API'si yazma/güncelleme kimliğini URL veya istemci gövdesinden kabul etmez", async () => {
  const route = await read(ROUTE_PATH);
  assert.match(route, /export async function POST\(/);
  assert.match(route, /export async function GET\(/);
  assert.doesNotMatch(route, /export async function (PUT|PATCH|DELETE)\(/);
  assert.doesNotMatch(route, /body\.studentId|body\.student_id|payload\.studentId|payload\.student_id/);
});
