import assert from "node:assert/strict";
import test from "node:test";
import { BASES, ROAD } from "../src/lib/zihin-arenasi/neon-city.ts";
import { ARENA_WORDS } from "../src/lib/zihin-arenasi/word-content.ts";
import { DIFFICULTY_RULES, attentionDecoys, deliveryAccuracy, validArenaSettings } from "../src/lib/zihin-arenasi/modes.ts";
import { makeMatchFrame, rankArena, SERVER_TICK_MS } from "../src/lib/zihin-arenasi/network.ts";
import { CARD_REFRESH_MS, COUNTDOWN_MS, RECOVERY_MS, RESPAWN_MS, createArena, createNetworkArena, disconnectArenaPlayer, startArena, stepArena } from "../src/lib/zihin-arenasi/simulation.ts";

function run(state, elapsed, inputs = {}) {
  const events = [];
  for (let ms = 0; ms < elapsed; ms += SERVER_TICK_MS) stepArena(state, inputs, events, SERVER_TICK_MS);
  return events;
}

function started(mode, difficulty = "easy", slots = [0, 1]) {
  const settings = { mode, difficulty };
  const state = slots.length === 1
    ? createArena(slots, () => 0.34, settings)
    : createNetworkArena(slots, 60_000, () => 0.34, settings);
  startArena(state);
  run(state, COUNTDOWN_MS);
  return state;
}

function deliver(state, player, word) {
  const card = state.cards.find((entry) => entry.word === word && entry.location.kind === "ground"
    && (!entry.reserved || entry.targetSlot === player.slot));
  assert.ok(card, `Available card for ${word}`);
  player.position = card.location.position;
  run(state, SERVER_TICK_MS, { [player.slot]: { x: 0, y: 0, pickup: true } });
  assert.equal(player.carryId, card.id);
  player.position = BASES[player.slot];
  return run(state, SERVER_TICK_MS).find((event) => event.slot === player.slot);
}

test("classroom catalogue has 200 distinct Turkish words and validates settings", () => {
  assert.ok(ARENA_WORDS.length >= 200);
  assert.equal(new Set(ARENA_WORDS).size, ARENA_WORDS.length);
  assert.ok(ARENA_WORDS.every((word) => /^[A-ZÇĞİÖŞÜÂÎÛ]+$/u.test(word)));
  for (const word of ["KALEM", "ELMA", "KİTAP", "BULUT", "RÜZGÂR"]) assert.ok(ARENA_WORDS.includes(word));
  assert.equal(validArenaSettings("toString", "easy"), undefined);
  assert.equal(validArenaSettings("sequence", "pro"), undefined);
});

test("both memory modes expose the exact list length and reveal time for all difficulties", () => {
  for (const [difficulty, rule] of Object.entries(DIFFICULTY_RULES)) {
    for (const mode of ["memory", "sequence"]) {
      const state = started(mode, difficulty, [1]);
      const during = makeMatchFrame(state, 1);
      assert.equal(during.task.words.length, mode === "memory" ? rule.memoryCount : rule.sequenceCount);
      assert.equal(during.task.revealSeconds, rule.revealMs / 1000);
      run(state, rule.revealMs - SERVER_TICK_MS);
      assert.equal(makeMatchFrame(state, 1).task.revealSeconds, 1);
      run(state, SERVER_TICK_MS);
      const hidden = makeMatchFrame(state, 1);
      assert.ok(!Object.hasOwn(hidden.task, "words"));
    }
  }
});

test("Target Word uses the expanded catalogue after the familiar opening board", () => {
  const state = started("word", "hard", [1]);
  const [player] = state.players;
  assert.equal(state.remainingTargets.length, ARENA_WORDS.length - 1);
  state.remainingTargets.unshift("KÜTÜPHANE");
  assert.equal(deliver(state, player, state.target).points, 100);
  run(state, RESPAWN_MS);
  assert.equal(state.target, "KÜTÜPHANE");
  assert.equal(new Set(state.cards.map((card) => card.word)).size, state.cards.length);
  assert.equal(deliver(state, player, "KÜTÜPHANE").points, 100);
});

test("six hard memory tasks use a stable and readable 20-card common board with private views", () => {
  const state = started("memory", "hard", [0, 1, 2, 3, 4, 5]);
  const board = state.cards.map((card) => card.word);
  assert.equal(board.length, 20);
  assert.equal(new Set(board).size, 20);
  const lists = new Set(state.players.map(({ task }) => task.words.join(",")));
  assert.equal(lists.size, 6);
  const protectedWords = new Set(state.players.flatMap(({ task }) => task.words));
  const view = makeMatchFrame(state, 0);
  assert.deepEqual(view.task.words, state.players[0].task.words);
  assert.ok(view.players.every((player) => !Object.hasOwn(player, "task") && !Object.hasOwn(player, "targetHistory")));
  assert.ok(view.cards.every((card) => !Object.hasOwn(card, "memoryWord")));
  assert.deepEqual(view.cards, makeMatchFrame(state, 4).cards);
  run(state, CARD_REFRESH_MS + 22_000);
  for (const word of protectedWords) assert.ok(state.cards.some((card) => card.word === word));
  assert.ok(state.cards.some((card, index) => card.word !== board[index]));
});

test("Memory Hunt scores unordered words once, then advances only that player's task", () => {
  const state = started("memory");
  const [player, opponent] = state.players;
  run(state, 10_000);
  const original = player.task;
  const other = opponent.task;
  const [first, second, third] = original.words;
  assert.equal(deliver(state, player, third).points, 100);
  run(state, RESPAWN_MS);
  assert.equal(deliver(state, player, third).points, -25);
  assert.equal(original.delivered.length, 1);

  const otherCard = state.cards.find((entry) => entry.word === other.words[0] && !original.words.includes(entry.word));
  if (otherCard) {
    opponent.position = otherCard.spawn;
    run(state, SERVER_TICK_MS, { [opponent.slot]: { x: 0, y: 0, pickup: true } });
    assert.equal(opponent.carryId, otherCard.id);
  }
  assert.equal(deliver(state, player, first).points, 100);
  const event = deliver(state, player, second);
  assert.equal(event.taskCompleted, true);
  assert.equal(player.score, 275);
  assert.equal(player.wrong, 1);
  assert.equal(player.completedTasks, 1);
  assert.equal(player.longestTask, 3);
  assert.equal(player.task.id, 2);
  assert.ok(player.task.words.every((word) => !original.words.includes(word)));
  assert.equal(opponent.task, other);
  if (otherCard) assert.equal(otherCard.location.kind, "carried");
  assert.equal(deliveryAccuracy(player.correct, player.wrong), 75);
});

test("Sequential Memory penalizes wrong order while retaining the next step", () => {
  const state = started("sequence", "medium");
  const [player] = state.players;
  run(state, 8000);
  const original = player.task;
  const [first, second, third, fourth] = original.words;
  assert.equal(deliver(state, player, second).type, "wrong");
  assert.equal(player.score, 0);
  assert.equal(original.delivered.length, 0);
  assert.equal(deliver(state, player, first).type, "correct");
  run(state, RESPAWN_MS);
  assert.equal(deliver(state, player, second).type, "correct");
  assert.equal(deliver(state, player, third).type, "correct");
  assert.equal(deliver(state, player, fourth).taskCompleted, true);
  assert.equal(player.score, 400);
  assert.equal(player.longestTask, 4);
  assert.equal(player.task.id, 2);
  assert.equal(player.task.delivered.length, 0);
});

test("reveal blocks movement and collisions only for the owner while time and rivals continue", () => {
  const state = started("memory");
  run(state, 10_000);
  const [player, opponent] = state.players;
  for (const word of player.task.words) deliver(state, player, word);
  const task = player.task;
  const originalOpponent = opponent.position;
  player.position = { ...state.vehicles[0].position };
  const protectedPosition = player.position;
  const clock = state.elapsedMs;
  const events = run(state, 250, { 0: { x: 1, y: 0 }, 1: { x: 1, y: 0 } });
  assert.deepEqual(player.position, protectedPosition);
  assert.ok(!events.some((event) => event.slot === 0));
  assert.notDeepEqual(opponent.position, originalOpponent);
  assert.equal(state.elapsedMs, clock + 250);

  disconnectArenaPlayer(state, player.slot, []);
  run(state, 500);
  player.online = true;
  assert.equal(player.task, task);
  assert.equal(player.score, 300);
  assert.equal(player.completedTasks, 1);
  assert.equal(makeMatchFrame(state, 0).task.words, task.words);
});

test("collision after reveal drops memory cargo without clearing progress or the target card", () => {
  const state = started("memory");
  run(state, 10_000);
  const [player] = state.players;
  const [first, second] = player.task.words;
  deliver(state, player, first);
  const card = state.cards.find((entry) => entry.word === second);
  player.position = card.spawn;
  run(state, SERVER_TICK_MS, { [player.slot]: { x: 0, y: 0, pickup: true } });
  player.position = { ...state.vehicles[0].position };
  const [event] = run(state, SERVER_TICK_MS);
  assert.equal(event.type, "drop");
  assert.equal(card.word, second);
  assert.equal(card.location.kind, "ground");
  assert.ok(card.location.position.y < ROAD.top || card.location.position.y > ROAD.bottom);
  assert.equal(player.recoverUntil - state.elapsedMs, RECOVERY_MS);
  disconnectArenaPlayer(state, player.slot, []);
  assert.deepEqual(makeMatchFrame(state, 0).task, { id: 1, done: 1, total: 3, revealSeconds: 0 });
  player.online = true;
  assert.equal(player.task.delivered[0], first);
});

test("Attention Trap validates exact matches and updates only the scorer's target", () => {
  for (const [difficulty, rule] of Object.entries(DIFFICULTY_RULES)) {
    const state = started("attention", difficulty);
    const [player, opponent] = state.players;
    const original = player.target;
    const peerTarget = opponent.target;
    assert.equal(original.length, rule.codeLength);
    assert.equal(new Set(state.cards.map((card) => card.word)).size, state.cards.length);
    assert.ok(state.cards.every((card) => card.word.length === rule.codeLength));
    const decoy = state.cards.find((card) => card.decoySlot === player.slot);
    assert.ok(attentionDecoys(original, true).includes(decoy.word) || attentionDecoys(original).includes(decoy.word));
    assert.equal(deliver(state, player, decoy.word).type, "wrong");
    assert.equal(deliver(state, player, original).points, 100);
    assert.notEqual(player.target, original);
    assert.equal(opponent.target, peerTarget);
    run(state, RESPAWN_MS);
    assert.ok(state.cards.some((card) => card.word === player.target && card.location.kind === "ground"));
  }
});

test("the final ranking reports accuracy and task records without revealing hidden answers", () => {
  const state = started("sequence");
  const [player] = state.players;
  run(state, 10_000);
  for (const word of player.task.words) deliver(state, player, word);
  state.elapsedMs = state.durationMs - SERVER_TICK_MS;
  run(state, SERVER_TICK_MS);
  const published = makeMatchFrame(state, 0);
  assert.equal(published.phase, "finished");
  assert.equal(published.task.words, undefined);
  const [first] = rankArena(published, []);
  assert.deepEqual([first.completedTasks, first.longestTask, first.accuracy], [1, 3, 100]);
});

test("Attention Trap keeps six targets distant and moves a delivered target to a new spot", () => {
  const state = started("attention", "easy", [0, 1, 2, 3, 4, 5]);
  const targets = state.cards.filter((card) => card.targetSlot !== undefined);
  assert.equal(new Set(targets.map(({ spawn }) => spawn)).size, 6);
  for (const card of targets) {
    const base = BASES[card.targetSlot];
    assert.ok(Math.hypot(card.spawn.x - base.x, card.spawn.y - base.y) >= 310);
  }
  const player = state.players[0];
  const [card] = targets;
  const old = card.spawn;
  assert.equal(deliver(state, player, card.word).points, 100);
  run(state, RESPAWN_MS);
  assert.notDeepEqual(card.spawn, old);
  assert.ok(Math.hypot(card.spawn.x - player.position.x, card.spawn.y - player.position.y) >= 310);
});
