import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DeliveryError, ResultsOutbox } from "../services/zihin-arenasi/results-outbox.ts";

async function directoryFor(test) {
  const directory = await mkdtemp(join(tmpdir(), "zihin-arena-outbox-"));
  test.after(async () => {
    for (const file of await readdir(directory)) await unlink(join(directory, file));
    await rmdir(directory);
  });
  return directory;
}

test("Arena outbox persists completion, prevents in-flight duplicate delivery and retries after backoff", async (context) => {
  const directory = await directoryFor(context);
  const match = randomUUID();
  const result = { match, outcome: "completed", scores: [{ slot: 0, score: 100, correct: 1, wrong: 0, completedTasks: 1, longestTask: 0 }] };
  let attempts = 0;
  const outbox = new ResultsOutbox(directory, async (saved) => {
    assert.deepEqual(saved, result);
    if (++attempts === 1) throw new DeliveryError("test_unavailable", true);
  });
  outbox.begin(match);
  outbox.finish(result);
  outbox.finish({ match, outcome: "cancelled", scores: [] });
  assert.deepEqual(JSON.parse(await readFile(join(directory, match + ".json"), "utf8")), result);
  await Promise.all([outbox.flush(), outbox.flush()]);
  assert.equal(attempts, 1);
  await outbox.flush();
  assert.equal(attempts, 1);
  await outbox.flush(Date.now() + 5000);
  assert.equal(attempts, 2);
  assert.equal(outbox.size, 0);
  assert.deepEqual(await readdir(directory), []);
});

test("Arena outbox replays the saved final score and cancels a crash-interrupted game", async (context) => {
  const directory = await directoryFor(context);
  const completed = randomUUID();
  const active = randomUUID();
  const outbox = new ResultsOutbox(directory, async () => assert.fail("No flush before restart"));
  outbox.begin(completed);
  outbox.begin(active);
  outbox.finish({ match: completed, outcome: "completed", scores: [] });
  const sent = new Map();
  const restarted = new ResultsOutbox(directory, async (record) => { sent.set(record.match, record); });
  assert.equal(restarted.size, 2);
  assert.throws(() => restarted.begin(active), /already recorded/);
  await restarted.flush();
  assert.deepEqual(sent.get(active), { match: active, outcome: "cancelled", scores: [] });
  assert.equal(sent.get(completed)?.outcome, "completed");
  assert.equal(restarted.size, 0);
});
