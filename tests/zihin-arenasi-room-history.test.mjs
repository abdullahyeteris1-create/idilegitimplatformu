import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("student history requires room membership and exposes only the live-board result fields", async () => {
  const source = await readFile(new URL("../src/lib/zihin-arenasi/platform-server.ts", import.meta.url), "utf8");
  const reader = source.slice(source.indexOf("export async function readArenaRoom"), source.indexOf("function arenaGameUrl"));

  assert.ok(reader.indexOf("membership(id, actor.studentId)") < reader.indexOf("from(\"arena_match_results\")"));
  assert.match(reader, /\.eq\("match_id", selected\.id\)\.order\("rank"\)\.order\("slot"\)/);
  assert.doesNotMatch(reader, /\.eq\("student_id", actor\.studentId\)/);
  assert.match(reader, /accuracy: actor\.role === "teacher" \? row\.accuracy : 0/);
  assert.match(reader, /completedTasks: actor\.role === "teacher" \? row\.completed_tasks : 0/);
  assert.match(reader, /longestTask: actor\.role === "teacher" \? row\.longest_task : 0/);

  const client = await readFile(new URL("../src/components/zihin-arenasi/PlatformArenaRoomClient.tsx", import.meta.url), "utf8");
  assert.match(client, /PlatformScoreTable results=\{room\.results\} showDetails=\{teacher\}/);
});

test("teacher history verifies ownership and only selects matches in the requested room", async () => {
  const source = await readFile(new URL("../src/lib/zihin-arenasi/platform-server.ts", import.meta.url), "utf8");
  const reader = source.slice(source.indexOf("export async function readArenaRoom"), source.indexOf("function arenaGameUrl"));

  assert.match(reader, /room\.owner_hash !== actor\.ownerHash/);
  assert.match(reader, /\.eq\("room_id", id\).*?limit\(actor\.role === "teacher" \? 20 : 1\)/s);
  assert.match(reader, /requestedMatch && actor\.role === "teacher" \? history\.find\(\(row\) => row\.id === requestedMatch\) : current/);
  assert.match(reader, /\.eq\("match_id", selected\.id\)/);
  assert.match(reader, /accuracy: actor\.role === "teacher" \? row\.accuracy/);
});
