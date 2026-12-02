import assert from "node:assert/strict";
import test from "node:test";
import { BASES, ROAD } from "../src/lib/zihin-arenasi/neon-city.ts";
import { arenaCardFootprint, arenaWalkDistance, isArenaCardPositionClear } from "../src/lib/zihin-arenasi/card-placement.ts";
import { makeMatchFrame, rankArena, SERVER_TICK_MS } from "../src/lib/zihin-arenasi/network.ts";
import { COUNTDOWN_MS, PICKUP_HOLD_MS, RECOVERY_MS, createNetworkArena, disconnectArenaPlayer, startArena, stepArena } from "../src/lib/zihin-arenasi/simulation.ts";

function arena() {
  const state = createNetworkArena([0, 1, 2, 3, 4, 5], 60_000, () => 0.35);
  startArena(state);
  for (let i = 0; i < COUNTDOWN_MS / SERVER_TICK_MS; i++) tick(state);
  return state;
}

function tick(state, inputs, events = []) {
  stepArena(state, inputs, events, SERVER_TICK_MS);
  return events;
}

function hold(state, events = []) {
  for (let ms = 0; ms < PICKUP_HOLD_MS; ms += SERVER_TICK_MS) tick(state, {}, events);
  return events;
}

test("server pickup hold takes exactly 500 ms in every mode and is included in authoritative snapshots", () => {
  for (const mode of ["word", "memory", "sequence", "attention"]) {
    const state = createNetworkArena([0, 1], 60_000, () => 0.35, { mode, difficulty: "easy" });
    startArena(state);
    for (let ms = 0; ms < COUNTDOWN_MS; ms += SERVER_TICK_MS) tick(state);
    const player = state.players[0];
    if (player.task) player.task.revealUntil = 0;
    const card = state.cards.find((entry) => entry.location.kind === "ground"
      && (!entry.reserved || entry.targetSlot === player.slot));
    player.position = card.spawn;
    for (let ms = 0; ms < PICKUP_HOLD_MS - SERVER_TICK_MS; ms += SERVER_TICK_MS) tick(state);
    assert.equal(player.carryId, null, mode);
    assert.equal(player.pickupProgressMs, PICKUP_HOLD_MS - SERVER_TICK_MS, mode);
    const snapshot = makeMatchFrame(state, player.slot);
    assert.equal(snapshot.players.find((entry) => entry.slot === player.slot).pickupCardId, card.id, mode);
    assert.equal(snapshot.players.find((entry) => entry.slot === player.slot).pickupProgressMs, PICKUP_HOLD_MS - SERVER_TICK_MS, mode);
    tick(state);
    assert.equal(player.carryId, card.id, mode);
    assert.equal(player.pickupCardId, null, mode);
    assert.equal(player.pickupProgressMs, 0, mode);
  }
});

test("leaving early, collision recovery, disconnect, and existing cargo reset pickup progress", () => {
  const state = arena();
  const [player] = state.players;
  const card = state.cards.find((entry) => entry.targetSlot === player.slot && entry.reserved);
  player.position = card.spawn;
  for (let ms = 0; ms < PICKUP_HOLD_MS - SERVER_TICK_MS; ms += SERVER_TICK_MS) tick(state);
  assert.equal(player.pickupProgressMs, PICKUP_HOLD_MS - SERVER_TICK_MS);
  player.position = BASES[5];
  tick(state);
  assert.equal(player.pickupCardId, null);
  assert.equal(player.pickupProgressMs, 0);

  player.position = card.spawn;
  for (let ms = 0; ms < PICKUP_HOLD_MS - SERVER_TICK_MS; ms += SERVER_TICK_MS) tick(state);
  player.position = { ...state.vehicles[0].position };
  tick(state);
  assert.equal(player.pickupCardId, null);
  assert.equal(player.pickupProgressMs, 0);
  player.position = card.spawn;
  tick(state);
  assert.equal(player.pickupProgressMs, 0);
  runFor(state, RECOVERY_MS);
  hold(state);
  assert.equal(player.carryId, card.id);

  player.position = card.spawn;
  tick(state);
  assert.equal(player.pickupProgressMs, 0);
  disconnectArenaPlayer(state, player.slot, []);
  assert.equal(player.pickupCardId, null);
  assert.equal(player.pickupProgressMs, 0);
});

function runFor(state, duration) {
  for (let ms = 0; ms < duration; ms += SERVER_TICK_MS) tick(state);
}

test("each of six unique targets has two navigable city spawn points away from bases", () => {
  const state = arena();
  assert.equal(new Set(state.players.map((player) => player.target)).size, 6);
  for (const player of state.players) {
    const assigned = state.cards.filter((card) => card.targetSlot === player.slot);
    assert.equal(assigned.length, 2);
    for (const card of assigned) {
      const base = BASES[player.slot];
      assert.equal(card.word, player.target);
      const distance = arenaWalkDistance(base, card.spawn);
      assert.ok(distance !== undefined && distance >= 170);
      assert.ok(isArenaCardPositionClear(card.spawn, arenaCardFootprint(card.word)));
      if (card.reserved) {
        const maxDistance = { easy: 520, medium: 640, hard: 850 }[state.settings.difficulty];
        assert.ok(distance <= maxDistance, `${state.settings.difficulty} target distance ${distance} <= ${maxDistance}`);
      }
    }
  }
});

test("contested public card has one owner and every other player keeps a reserved target", () => {
  const state = arena();
  state.vehicles = [];
  const [first, second, third] = state.players;
  const target = state.cards.find((card) => card.targetSlot === third.slot && !card.reserved);
  first.position = second.position = target.spawn;
  const events = hold(state);
  assert.equal(events.filter((event) => event.type === "pickup").length, 1);
  assert.equal(second.carryId, null);
  assert.deepEqual(target.location, { kind: "carried", slot: first.slot });
  const reserved = state.cards.find((card) => card.targetSlot === third.slot && card.reserved);
  second.position = reserved.spawn;
  tick(state);
  assert.equal(second.carryId, null);
  assert.equal(reserved.location.kind, "ground");
});

test("a delivery changes only its owner's target and never replaces a carried card", () => {
  const state = arena();
  const [first, second] = state.players;
  const oldTarget = first.target;
  const rivalTarget = second.target;
  const reserved = state.cards.find((card) => card.targetSlot === first.slot && card.reserved);
  const publicCard = state.cards.find((card) => card.targetSlot === first.slot && !card.reserved);
  first.position = reserved.spawn;
  second.position = publicCard.spawn;
  hold(state);
  first.position = BASES[first.slot];
  assert.equal(tick(state)[0].points, 100);
  assert.notEqual(first.target, oldTarget);
  assert.equal(second.target, rivalTarget);
  assert.equal(second.carryId, publicCard.id);
  assert.equal(publicCard.word, oldTarget);
  for (let i = 0; i < 21_000 / SERVER_TICK_MS; i++) tick(state);
  assert.equal(publicCard.word, oldTarget);
  assert.equal(reserved.word, first.target);
  assert.equal(state.cards.filter((card) => card.targetSlot === second.slot && card.word === rivalTarget).length, 2);
  second.position = BASES[second.slot];
  assert.equal(tick(state)[0].type, "wrong");
  assert.equal(second.score, 0);
  assert.equal(second.wrong, 1);
});

test("car impact is processed once per recovery, then a disconnect drops safely and stops motion", () => {
  const state = arena();
  const [player] = state.players;
  const card = state.cards.find((entry) => entry.targetSlot === player.slot && entry.reserved);
  player.position = card.spawn;
  hold(state);
  player.position = { ...state.vehicles[0].position };
  const impact = tick(state);
  assert.equal(impact[0].type, "drop");
  assert.equal(card.location.kind, "ground");
  assert.ok(card.location.position.y <= ROAD.top || card.location.position.y >= ROAD.bottom);
  for (let i = 0; i < RECOVERY_MS / SERVER_TICK_MS - 1; i++) assert.equal(tick(state).length, 0);
  player.position = card.location.position;
  hold(state);
  assert.equal(player.carryId, card.id);
  const events = [];
  disconnectArenaPlayer(state, player.slot, events);
  assert.equal(events.length, 1);
  const position = player.position;
  tick(state, { [player.slot]: { x: 1, y: 1 } });
  assert.deepEqual(player.position, position);
  assert.equal(player.carryId, null);
});

test("the server clock ends gameplay and ranks ties by wrong deliveries", () => {
  const state = arena();
  const [first, second, third] = state.players;
  first.score = second.score = third.score = 100;
  first.wrong = second.wrong = 1;
  third.wrong = 0;
  state.elapsedMs = 59_950;
  const position = first.position;
  assert.deepEqual(tick(state, { 0: { x: 1, y: 0 } }), []);
  assert.equal(state.phase, "finished");
  assert.equal(state.elapsedMs, 60_000);
  assert.deepEqual(first.position, position);
  assert.deepEqual(rankArena(state, []).slice(0, 4).map(({ slot, rank }) => [slot, rank]), [[2, 1], [0, 2], [1, 2], [3, 4]]);
});
