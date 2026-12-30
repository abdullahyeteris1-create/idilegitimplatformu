import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const routePath = "../src/app/api/student/results/route.ts";
const appPath = "../src/dikkat-dedektifi/App.tsx";
const repositoryPath = "../src/lib/results/secureResultRepository.ts";

async function read(path) {
  return readFile(new URL(path, import.meta.url), "utf8");
}

test("Dikkat Dedektifi result schema bounds its mode, levels, score details, and payload size", async () => {
  const route = await read(routePath);
  const start = route.indexOf('"dikkat-dedektifi": {');
  assert.ok(start >= 0);
  const end = route.indexOf("\n  },", start);
  assert.ok(end > start);
  const schema = route.slice(start, end);

  assert.match(schema, /mode: \{ type: "string", values: \["count", "mark", "odd", "double", "memory"\] \}/);
  assert.match(schema, /startLevel: \{ type: "integer", min: 1, max: 10 \}/);
  assert.match(schema, /endLevel: \{ type: "integer", min: 1, max: 10 \}/);
  assert.match(schema, /accuracy: \{ type: "integer", min: 0, max: 100 \}/);
  assert.match(schema, /totalScore: \{ type: "integer", min: 0, max: 100_000_000 \}/);
  assert.match(route, /MAX_DETAILS_BYTES = 8 \* 1024/);
});

test("Dikkat Dedektifi result identity comes from signed student access and duplicate submissions are idempotent", async () => {
  const route = await read(routePath);
  const app = await read(appPath);
  const repository = await read(repositoryPath);

  assert.match(route, /const access = await verifyStudentAccess\(request\)/);
  assert.match(route, /studentId: access\.studentId/);
  assert.match(route, /FORBIDDEN_BODY_KEYS = new Set\(\[.*studentid/s);
  assert.match(app, /submissionKey:`dikkat-dedektifi-\$\{session\.id\}`/);
  assert.match(repository, /\.eq\("student_id", studentId\)/);
  assert.match(repository, /\.eq\("submission_key", submissionKey\)/);
  assert.match(repository, /UNIQUE_VIOLATION/);
});

test("Dikkat Dedektifi local state is scoped by student ID", async () => {
  const app = await read(appPath);
  assert.match(app, /idil-dikkat-dedektifi-v1:\$\{studentId\}/);
});
