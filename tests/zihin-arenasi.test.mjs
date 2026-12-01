import assert from "node:assert/strict";
import test from "node:test";
import { BASES, BUILDINGS, PLAYER_RADIUS, ROAD, TRAFFIC, TRAFFIC_COUNTS, VEHICLE_SIZE, WORLD, trafficForDifficulty } from "../src/lib/zihin-arenasi/neon-city.ts";
import { CARD_REFRESH_MS, COUNTDOWN_MS, DROP_RETURN_MS, MATCH_MS, PICKUP_HOLD_MS, RECOVERY_MS, RESPAWN_MS, TICK_MS, createArena, startArena, stepArena } from "../src/lib/zihin-arenasi/simulation.ts";
import { ARENA_MODES, ARENA_DIFFICULTIES } from "../src/lib/zihin-arenasi/modes.ts";
import { makeMatchFrame } from "../src/lib/zihin-arenasi/network.ts";
import { drawWords, normalizeWord, WORD_GROUPS } from "../src/lib/zihin-arenasi/words.ts";

function advance(state, milliseconds, inputs = {}, events = []) {
  for (let ms = 0; ms < milliseconds; ms += TICK_MS) stepArena(state, inputs, events);
  return events;
}

function playing(slots = [1]) {
  const state = createArena(slots, () => 0);
  startArena(state);
  advance(state, COUNTDOWN_MS);
  return state;
}

test("difficulty traffic counts are shared by all modes and cars stay spaced on unchanged-speed lanes", () => {
  assert.deepEqual(TRAFFIC_COUNTS, { easy: 5, medium: 5, hard: 6 });

  for (const difficulty of Object.keys(ARENA_DIFFICULTIES)) {
    for (const roadVariant of [0, 1]) {
      const routes = trafficForDifficulty(difficulty, roadVariant);
      assert.equal(routes.length, TRAFFIC_COUNTS[difficulty]);
      assert.deepEqual(routes.slice(0, TRAFFIC.length), TRAFFIC, `${difficulty} keeps the original routes`);
      for (const laneY of new Set(routes.map(({ y }) => y))) {
        const lane = routes.filter(({ y }) => y === laneY);
        const positions = lane.map(({ start }) => ((start + WORLD.width + 110) % (WORLD.width + 110))).sort((a, b) => a - b);
        const gaps = positions.map((position, index) => {
          const next = positions[(index + 1) % positions.length] + (index === positions.length - 1 ? WORLD.width + 110 : 0);
          return next - position;
        });
        assert.ok(Math.min(...gaps) >= VEHICLE_SIZE.width + 100, `${difficulty} lane ${laneY} keeps safe headway`);
        assert.equal(new Set(lane.map(({ speed }) => speed)).size, 1, `${difficulty} lane ${laneY} keeps vehicle speed`);
      }
    }

    for (const mode of Object.keys(ARENA_MODES)) {
      const state = createArena([0, 1, 2, 3, 4, 5], () => 0.42, { mode, difficulty });
      const solo = createArena([0], () => 0.42, { mode, difficulty });
      assert.equal(state.vehicles.length, TRAFFIC_COUNTS[difficulty], `${mode}/${difficulty} uses the shared traffic count`);
      assert.deepEqual(state.vehicles.map(({ position }) => position.y), state.trafficRoutes.map(({ y }) => y));
      assert.deepEqual(solo.vehicles, state.vehicles, `${mode}/${difficulty} matches solo and multiplayer traffic`);
      assert.equal("trafficRoutes" in makeMatchFrame(state, null), false, "internal route data is not added to network snapshots");
    }
  }
  assert.deepEqual(trafficForDifficulty("easy", 0).map(({ y }) => y).slice(4), [318]);
  assert.deepEqual(trafficForDifficulty("easy", 1).map(({ y }) => y).slice(4), [362]);
});

test("one fixed countdown, 120 seconds of play and a clean new match", () => {
  const state = createArena([1], () => 0);
  const player = state.players[0];
  const home = player.position;
  startArena(state);
  advance(state, COUNTDOWN_MS - TICK_MS, { 1: { x: -1, y: 0 } });
  assert.equal(state.phase, "countdown");
  assert.deepEqual(player.position, home);
  stepArena(state);
  assert.equal(state.phase, "playing");
  advance(state, MATCH_MS - TICK_MS);
  assert.equal(state.phase, "playing");
  stepArena(state);
  assert.equal(state.phase, "finished");
  stepArena(state, { 1: { x: -1, y: 0 } });
  assert.equal(state.elapsedMs, 120_000);
  assert.deepEqual(player.position, home);
  const restarted = playing();
  assert.equal(restarted.elapsedMs, 0);
  assert.equal(restarted.players[0].score, 0);
  assert.equal(restarted.players[0].carryId, null);
  assert.ok(restarted.cards.every((card) => card.location.kind === "ground"));
});

test("diagonal speed matches straight speed, analog input scales and world edges are solid", () => {
  const straight = playing();
  const diagonal = playing();
  const analog = playing();
  const start = straight.players[0].position;
  stepArena(straight, { 1: { x: 1, y: 0 } });
  stepArena(diagonal, { 1: { x: 1, y: 1 } });
  stepArena(analog, { 1: { x: 0.5, y: 0 } });
  const distance = (arena) => Math.hypot(arena.players[0].position.x - start.x, arena.players[0].position.y - start.y);
  assert.ok(Math.abs(distance(straight) - distance(diagonal)) < 0.001);
  assert.ok(Math.abs(distance(straight) / 2 - distance(analog)) < 0.001);
  straight.players[0].position = { x: PLAYER_RADIUS + 1, y: 580 };
  stepArena(straight, { 1: { x: -1, y: 0 } });
  assert.equal(straight.players[0].position.x, PLAYER_RADIUS);
});

test("player cannot enter a building and keeps moving along its wall", () => {
  const state = playing();
  const building = BUILDINGS[0];
  const player = state.players[0];
  const x = building.x - PLAYER_RADIUS;
  const y = building.y + 23;
  player.position = { x, y };
  stepArena(state, { 1: { x: 1, y: 1 } });
  assert.equal(player.position.x, x);
  assert.ok(player.position.y > y);
});

test("one owner per card and one carried card per player across six slots", () => {
  const state = playing([0, 1, 2, 3, 4, 5]);
  const [first, second] = state.players;
  const [card, other] = state.cards;
  first.position = card.spawn;
  second.position = card.spawn;
  advance(state, PICKUP_HOLD_MS);
  assert.deepEqual(card.location, { kind: "carried", slot: first.slot });
  assert.equal(second.carryId, null);
  first.position = other.spawn;
  stepArena(state);
  assert.equal(first.carryId, card.id);
  assert.equal(other.location.kind, "ground");
});

test("delivery only at the player's base, scoring, penalty and respawn", () => {
  const state = playing();
  const player = state.players[0];
  const correct = state.cards.find(({ word }) => word === state.target);
  const [wrong, anotherWrong] = state.cards.filter(({ word }) => word !== state.target);
  function collect(card) {
    player.position = card.spawn;
    advance(state, PICKUP_HOLD_MS);
    assert.equal(player.carryId, card.id);
  }
  function deliver(card) {
    player.position = BASES[player.slot];
    const [event] = advance(state, TICK_MS);
    assert.equal(player.carryId, null);
    assert.equal(card.location.kind, "respawning");
    return event.type;
  }
  collect(wrong);
  assert.equal(deliver(wrong), "wrong");
  assert.equal(player.score, 0);
  const wrongWord = wrong.word;
  advance(state, RESPAWN_MS);
  assert.equal(wrong.location.kind, "ground");
  assert.notEqual(wrong.word, wrongWord);
  collect(correct);
  player.position = BASES[0];
  stepArena(state);
  assert.equal(player.carryId, correct.id);
  assert.equal(deliver(correct), "correct");
  assert.equal(player.score, 100);
  collect(anotherWrong);
  assert.equal(deliver(anotherWrong), "wrong");
  assert.equal(player.score, 75);
  assert.deepEqual([player.correct, player.wrong], [1, 2]);
  advance(state, RESPAWN_MS);
  assert.deepEqual(correct.location.position, correct.spawn);
  assert.equal(correct.location.kind, "ground");
});

test("moving traffic drops the card and movement returns after recovery", () => {
  const state = playing();
  const player = state.players[0];
  const card = state.cards[0];
  player.position = card.spawn;
  advance(state, PICKUP_HOLD_MS);
  const spot = { x: state.vehicles[0].position.x, y: TRAFFIC[0].y };
  player.position = spot;
  const [event] = advance(state, TICK_MS);
  assert.equal(event.type, "drop");
  assert.equal(player.carryId, null);
  assert.equal(card.location.kind, "ground");
  const curb = card.location.position;
  assert.deepEqual(event.cardPosition, curb);
  assert.ok(curb.y < ROAD.top);
  assert.ok(!BASES.some((base) => base.x === curb.x && base.y === curb.y));
  assert.notEqual(state.vehicles[0].position.x, TRAFFIC[0].start);
  advance(state, RECOVERY_MS - TICK_MS, { 1: { x: 0, y: -1 } });
  assert.deepEqual(player.position, spot);
  stepArena(state, { 1: { x: 0, y: -1 } });
  assert.ok(player.position.y < spot.y);
  assert.equal(card.location.kind, "ground");
  player.position = curb;
  advance(state, PICKUP_HOLD_MS);
  assert.equal(card.location.kind, "carried");
  assert.equal(player.carryId, card.id);
});

test("a dropped card returns to its original spawn after its return timer", () => {
  const state = playing();
  const card = state.cards[0];
  card.location = { kind: "ground", position: { x: 700, y: ROAD.top - 28 }, availableAt: 0, returnAt: DROP_RETURN_MS };
  advance(state, DROP_RETURN_MS);
  assert.equal(card.location.kind, "ground");
  assert.deepEqual(card.location.position, card.spawn);
});

test("idle cards refresh gradually without changing the target or a carried word", () => {
  const state = playing();
  const player = state.players[0];
  const card = state.cards.find(({ word }) => word !== state.target);
  player.position = card.spawn;
  advance(state, PICKUP_HOLD_MS);
  const carriedWord = card.word;
  const target = state.target;
  const initialWords = state.cards.map(({ word }) => word);
  player.position = { x: 560, y: 545 };
  advance(state, CARD_REFRESH_MS + 4500);
  assert.equal(state.target, target);
  assert.equal(card.word, carriedWord);
  assert.equal(card.location.kind, "carried");
  assert.ok(state.cards.some(({ word }, index) => word !== initialWords[index]));
  assert.equal(new Set(state.cards.map(({ word }) => word)).size, state.cards.length);
});

test("correct deliveries rotate to new targets and repopulate a unique board", () => {
  const state = playing();
  const player = state.players[0];
  const visited = new Set();
  for (let round = 0; round < WORD_GROUPS.length; round++) {
    assert.ok(!visited.has(state.target));
    visited.add(state.target);
    const target = state.cards.find(({ word }) => word === state.target);
    player.position = target.spawn;
    advance(state, PICKUP_HOLD_MS);
    player.position = BASES[1];
    const [event] = advance(state, TICK_MS);
    assert.equal(event.points, 100);
    advance(state, RESPAWN_MS);
    assert.ok(state.cards.every(({ location }) => location.kind === "ground"));
    assert.equal(new Set(state.cards.map(({ word }) => word)).size, state.cards.length);
  }
  assert.equal(player.correct, WORD_GROUPS.length);
});

test("each Turkish word group produces one target and seven distinct distractors", () => {
  WORD_GROUPS.forEach(({ target }, index) => {
    const round = drawWords(8, () => (index + 0.5) / WORD_GROUPS.length);
    assert.equal(round.target, target);
    assert.equal(new Set(round.words).size, 8);
    assert.equal(round.words.filter((word) => word === target).length, 1);
  });
  assert.equal(normalizeWord("  kiraz "), "KİRAZ");
  assert.equal(normalizeWord(" yıldız "), "YILDIZ");
});
