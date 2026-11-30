import assert from "node:assert/strict";
import test from "node:test";
import { makeMatchFrame, rankArena } from "../src/lib/zihin-arenasi/network.ts";
import { createNetworkArena, disconnectArenaPlayer, startArena } from "../src/lib/zihin-arenasi/simulation.ts";

test("six-player live match remains visible to a teacher observer without private tasks", () => {
  const slots = [0, 1, 2, 3, 4, 5];
  const state = createNetworkArena(slots, 120_000, () => 0.42, { mode: "sequence", difficulty: "medium" });
  startArena(state);
  const members = slots.map((slot) => ({ slot, name: `Öğrenci ${slot + 1}`, ready: true, connected: true }));
  const beforeDisconnect = makeMatchFrame(state, null);

  assert.equal(beforeDisconnect.players.length, 6);
  assert.equal(beforeDisconnect.task, undefined);
  assert.ok(beforeDisconnect.players.every((player) => player.task === undefined && player.target === undefined));
  assert.equal(rankArena(beforeDisconnect, members).length, 6);

  disconnectArenaPlayer(state, 4, []);
  members[4].connected = false;
  const afterDisconnect = makeMatchFrame(state, null);
  assert.equal(afterDisconnect.players.length, 6);
  assert.equal(afterDisconnect.players.find((player) => player.slot === 4)?.online, false);
  assert.equal(rankArena(afterDisconnect, members).length, 6);
});
