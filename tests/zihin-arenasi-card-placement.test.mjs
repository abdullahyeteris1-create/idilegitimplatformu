import assert from "node:assert/strict";
import test from "node:test";
import { COUNTDOWN_MS, PICKUP_HOLD_MS, RESPAWN_MS, createArena, createNetworkArena, startArena, stepArena } from "../src/lib/zihin-arenasi/simulation.ts";
import { ARENA_CARD_BASE_FONT_PX, layoutArenaCard } from "../src/lib/zihin-arenasi/card-layout.ts";
import { arenaCardFootprint, arenaRoundTripDistance, arenaWalkDistance, BASE_CARD_CLEARANCE, cardPlacementRegion, isArenaCardPositionClear } from "../src/lib/zihin-arenasi/card-placement.ts";
import { makeMatchFrame } from "../src/lib/zihin-arenasi/network.ts";
import { BASE_RADIUS, BASES, CARD_REGION_ANCHORS, PLAYER_RADIUS, SOLIDS, WORLD } from "../src/lib/zihin-arenasi/neon-city.ts";
import { ARENA_WORDS } from "../src/lib/zihin-arenasi/word-content.ts";

const slots = [0, 1, 2, 3, 4, 5];
const difficulties = ["easy", "medium", "hard"];
const modes = ["word", "memory", "sequence", "attention"];

function assertBoardSafe(state, mode, expectedCount) {
  assert.equal(state.cards.length, expectedCount, `${mode} keeps its card count`);
  const occupied = [];
  for (const card of state.cards) {
    const footprint = arenaCardFootprint(card.word);
    assert.ok(isArenaCardPositionClear(card.spawn, footprint, occupied), `${mode}/${card.word} safe spawn ${card.spawn.x},${card.spawn.y}`);
    occupied.push({ point: card.spawn, footprint });
    assert.ok(card.spawn.x >= footprint.width / 2 && card.spawn.x <= WORLD.width - footprint.width / 2);
    assert.ok(card.spawn.y >= footprint.height / 2 && card.spawn.y <= WORLD.height - footprint.height / 2);
    for (const solid of SOLIDS) {
      const left = card.spawn.x - footprint.width / 2;
      const right = card.spawn.x + footprint.width / 2;
      const top = card.spawn.y - footprint.height / 2;
      const bottom = card.spawn.y + footprint.height / 2;
      const intersects = left < solid.x + solid.width + 10 && right > solid.x - 10
        && top < solid.y + solid.height + 10 && bottom > solid.y - 10;
      assert.equal(intersects, false, `${mode}/${card.word} avoids solid geometry`);
    }
  }
}

function expectedSoloCards(mode, playerCount) {
  if (mode === "attention") return 8 + 2 * playerCount;
  return mode === "word" ? 8 : 20;
}

function rectDistance(point, base, footprint) {
  const dx = Math.max(Math.abs(base.x - point.x) - footprint.width / 2, 0);
  const dy = Math.max(Math.abs(base.y - point.y) - footprint.height / 2, 0);
  return Math.hypot(dx, dy);
}

function assertCardsStayOutsideBaseSafety(state) {
  for (const card of state.cards) {
    const footprint = arenaCardFootprint(card.word);
    for (const base of BASES) {
      assert.ok(rectDistance(card.spawn, base, footprint) >= BASE_RADIUS + BASE_CARD_CLEARANCE,
        `${card.word} clears base at ${base.x},${base.y}`);
    }
  }
}

function assertTargetDistanceBand(state) {
  const range = { easy: [170, 520], medium: [235, 640], hard: [300, 850] }[state.settings.difficulty];
  for (const player of state.players) {
    const base = BASES[player.slot];
    const target = state.cards.find((card) => card.targetSlot === player.slot && card.reserved);
    assert.ok(target, `slot ${player.slot} has a reserved objective`);
    const distance = arenaWalkDistance(base, target.spawn);
    assert.ok(distance !== undefined && distance >= range[0] && distance <= range[1],
      `${state.settings.difficulty} slot ${player.slot} objective walk distance ${distance?.toFixed(1)}`);
    const returnDistance = arenaWalkDistance(target.spawn, base);
    const roundTrip = arenaRoundTripDistance(base, target.spawn);
    assert.ok(returnDistance !== undefined && roundTrip !== undefined);
    assert.ok(returnDistance !== undefined && returnDistance >= range[0] - 32 && returnDistance <= range[1] + 32,
      `${state.settings.difficulty} slot ${player.slot} return distance ${returnDistance?.toFixed(1)}`);
    assert.equal(roundTrip, distance + returnDistance);
    assert.ok(roundTrip >= range[0] * 2 - 32 && roundTrip <= range[1] * 2 + 32,
      `${state.settings.difficulty} slot ${player.slot} full mission distance ${roundTrip?.toFixed(1)}`);
  }
}

function assertAttentionKeepsNearAndFarChoices(state) {
  for (const player of state.players) {
    const target = state.cards.find((entry) => entry.targetSlot === player.slot);
    const decoy = state.cards.find((entry) => entry.decoySlot === player.slot);
    assert.ok(target && decoy);
    const targetDistance = Math.hypot(target.spawn.x - BASES[player.slot].x, target.spawn.y - BASES[player.slot].y);
    const decoyDistance = Math.hypot(decoy.spawn.x - BASES[player.slot].x, decoy.spawn.y - BASES[player.slot].y);
    assert.notEqual(targetDistance, decoyDistance, `slot ${player.slot} retains distinct near/far card placement`);
  }
}

function reachableCardCenters(base) {
  const step = 16;
  const columns = Math.floor((WORLD.width - PLAYER_RADIUS * 2) / step) + 1;
  const rows = Math.floor((WORLD.height - PLAYER_RADIUS * 2) / step) + 1;
  const pointAt = (index) => ({ x: PLAYER_RADIUS + (index % columns) * step, y: PLAYER_RADIUS + Math.floor(index / columns) * step });
  const keyFor = (x, y) => Math.round((y - PLAYER_RADIUS) / step) * columns + Math.round((x - PLAYER_RADIUS) / step);
  const walkable = (point) => SOLIDS.every((solid) => {
    const x = Math.max(solid.x, Math.min(point.x, solid.x + solid.width));
    const y = Math.max(solid.y, Math.min(point.y, solid.y + solid.height));
    return (point.x - x) ** 2 + (point.y - y) ** 2 >= PLAYER_RADIUS ** 2;
  });
  const start = keyFor(base.x, base.y);
  const visited = new Set([start]);
  const queue = [start];
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    const col = current % columns;
    const neighbors = [col > 0 ? current - 1 : -1, col < columns - 1 ? current + 1 : -1,
      current - columns, current + columns];
    for (const next of neighbors) {
      if (next < 0 || next >= columns * rows || visited.has(next)) continue;
      if (!walkable(pointAt(next))) continue;
      visited.add(next);
      queue.push(next);
    }
  }
  return [...visited].map(pointAt);
}

test("card placement keeps every mode and difficulty collision-free without changing counts", () => {
  for (let seed = 1; seed <= 5; seed++) {
    let value = seed;
    const random = () => ((value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 0x100000000);
    for (const mode of modes) {
      for (const difficulty of difficulties) {
        const settings = { mode, difficulty };
        const solo = createArena(slots, random, settings);
        assertBoardSafe(solo, mode, mode === "word" ? 8 : 20);
        assertCardsStayOutsideBaseSafety(solo);
        if (mode === "attention") assertAttentionKeepsNearAndFarChoices(solo);
        const network = createNetworkArena(slots, 120_000, random, settings);
        assertBoardSafe(network, mode, 20);
        assertCardsStayOutsideBaseSafety(network);
        if (mode === "word") assertTargetDistanceBand(network);
        if (mode === "attention") assertAttentionKeepsNearAndFarChoices(network);
      }
    }
  }
  assert.equal(ARENA_CARD_BASE_FONT_PX, 18);
});

test("city objective distribution remains base-safe across 200 seeds, solo and 2–6 players", () => {
  const missionRoutes = { easy: [], medium: [], hard: [] };
  const playerSpreads = { easy: [], medium: [], hard: [] };
  for (let seed = 1; seed <= 200; seed++) {
    const playerCount = 2 + ((seed - 1) % 5);
    const lobby = slots.slice(0, playerCount);
    for (const mode of modes) for (const difficulty of difficulties) {
      let value = seed;
      const random = () => ((value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 0x100000000);
      const settings = { mode, difficulty };
      const solo = createArena(lobby, random, settings);
      assertBoardSafe(solo, mode, expectedSoloCards(mode, playerCount));
      assertCardsStayOutsideBaseSafety(solo);
      const state = createNetworkArena(lobby, 120_000, random, settings);
      assertBoardSafe(state, mode, mode === "word" ? 8 + 2 * playerCount : expectedSoloCards(mode, playerCount));
      assertCardsStayOutsideBaseSafety(state);
      if (mode === "word") {
        assertTargetDistanceBand(state);
        const routes = state.players.map((player) => {
          const target = state.cards.find((card) => card.targetSlot === player.slot && card.reserved);
          return arenaRoundTripDistance(BASES[player.slot], target.spawn);
        });
        assert.ok(routes.every((route) => route !== undefined));
        missionRoutes[difficulty].push(...routes);
        playerSpreads[difficulty].push(Math.max(...routes) - Math.min(...routes));
        const regions = new Set(state.cards.filter((card) => card.targetSlot !== undefined)
          .map((card) => cardPlacementRegion(card.spawn)));
        assert.ok(regions.size >= Math.ceil(Math.min(playerCount * 2, CARD_REGION_ANCHORS.length) * 0.65),
          `${playerCount} player targets span ${regions.size} city regions (seed ${seed}/${difficulty})`);
      }
      if (mode === "attention") assertAttentionKeepsNearAndFarChoices(state);
    }
  }
  for (const [difficulty, maxAverageSpread] of Object.entries({ easy: 220, medium: 250, hard: 225 })) {
    const spreads = playerSpreads[difficulty];
    const averageSpread = spreads.reduce((sum, value) => sum + value, 0) / spreads.length;
    assert.ok(averageSpread <= maxAverageSpread, `${difficulty} average team route spread ${averageSpread.toFixed(1)}`);
  }
  const averageRoute = (difficulty) => missionRoutes[difficulty].reduce((sum, value) => sum + value, 0)
    / missionRoutes[difficulty].length;
  assert.ok(averageRoute("easy") < averageRoute("medium") && averageRoute("medium") < averageRoute("hard"),
    "round-trip mission distances increase with difficulty");
});

test("long Turkish labels and numeric attention codes receive larger safe footprints", () => {
  assert.ok(arenaCardFootprint("SÜRDÜRÜLEBİLİRLİK").width > arenaCardFootprint("KİRAZ").width);
  assert.ok(arenaCardFootprint("001010101101010").width > arenaCardFootprint("012").width);
});

test("reserved worst-case card footprints contain rendered layouts on supported viewport ratios", () => {
  const samples = ["KAPLUMBAĞA", "SÜRDÜRÜLEBİLİRLİK", "001010101101010"];
  const viewports = [[320, 568], [390, 844], [768, 900], [1440, 1000], [844, 390]];
  const measure = (text) => [...text].reduce((width, char) => width + ("İŞĞM".includes(char) ? 11 : /\d/.test(char) ? 10 : 9), 0);
  for (const text of samples) for (const [width, height] of viewports) {
    const zoom = Math.max(width / WORLD.width, height / WORLD.height);
    const rendered = layoutArenaCard(measure(text), zoom, width);
    assert.ok(rendered.width <= arenaCardFootprint(text).width, `${text} ${width}x${height}`);
  }
});

test("placed cards remain reachable from the city paths", () => {
  for (const mode of modes) for (const difficulty of difficulties) {
    const state = createNetworkArena(slots, 120_000, () => 0.427, { mode, difficulty });
    const paths = BASES.map(reachableCardCenters);
    for (const card of state.cards) {
      const reachable = paths.some((points) => points.some((point) =>
        Math.hypot(point.x - card.spawn.x, point.y - card.spawn.y) <= 26));
      assert.ok(reachable, `${mode}/${difficulty}/${card.word} can be reached from a home path`);
    }
  }
});

test("a refreshed personal target receives a fresh collision-safe spawn", () => {
  const state = createNetworkArena(slots, 120_000, () => 0.73, { mode: "word", difficulty: "hard" });
  const longest = "KAPLUMBAĞA";
  state.remainingTargets = [longest, ...ARENA_WORDS.filter((word) => word !== longest)];
  const player = state.players[0];
  const card = state.cards.find((entry) => entry.targetSlot === player.slot && entry.reserved);
  assert.ok(card);
  startArena(state);
  for (let elapsed = 0; elapsed < COUNTDOWN_MS; elapsed += 20) stepArena(state);
  player.position = { ...card.spawn };
  for (let elapsed = 0; elapsed < PICKUP_HOLD_MS; elapsed += 20) stepArena(state);
  assert.equal(player.carryId, card.id);
  player.position = { ...BASES[player.slot] };
  stepArena(state);
  assert.equal(player.target, longest);
  for (let elapsed = 0; elapsed < RESPAWN_MS; elapsed += 20) stepArena(state);
  assertBoardSafe(state, "word", 20);
});

test("consecutive correct deliveries rotate each player's target away from recent regions over 200 seeds", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const playerCount = 2 + ((seed - 1) % 5);
    let value = seed;
    const random = () => ((value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 0x100000000);
    const state = createNetworkArena(slots.slice(0, playerCount), 120_000, random,
      { mode: "word", difficulty: difficulties[seed % difficulties.length] });
    state.vehicles = [];
    const player = state.players[(seed - 1) % playerCount];
    startArena(state);
    for (let elapsed = 0; elapsed < COUNTDOWN_MS; elapsed += 20) stepArena(state);
    for (let round = 0; round < 3; round++) {
      const oldRegions = new Set(state.cards.filter((card) => card.targetSlot === player.slot)
        .map((card) => cardPlacementRegion(card.spawn)));
      const target = state.cards.find((card) => card.targetSlot === player.slot && card.reserved);
      assert.ok(target);
      player.position = { ...target.spawn };
      for (let elapsed = 0; elapsed < PICKUP_HOLD_MS; elapsed += 20) stepArena(state);
      assert.equal(player.carryId, target.id);
      player.position = { ...BASES[player.slot] };
      stepArena(state);
      assert.ok(player.targetRegionHistory?.length);
      for (let elapsed = 0; elapsed < RESPAWN_MS; elapsed += 20) stepArena(state);
      const newTarget = state.cards.find((card) => card.targetSlot === player.slot && card.reserved);
      assert.ok(newTarget, `seed ${seed} round ${round} retains a reserved objective`);
      assert.ok(!oldRegions.has(cardPlacementRegion(newTarget.spawn)),
        `seed ${seed} round ${round} repeats the last target region`);
      assertCardsStayOutsideBaseSafety(state);
    }
  }
});

function spawnSnapshot(state) {
  return state.cards.map(({ id, spawn }) => ({ id, x: spawn.x, y: spawn.y }));
}

function finishCountdown(state) {
  startArena(state);
  for (let elapsed = 0; elapsed < COUNTDOWN_MS; elapsed += 20) stepArena(state);
}

function deliverPersonalTarget(state, player) {
  const card = state.cards.find((entry) => entry.targetSlot === player.slot && entry.reserved);
  assert.ok(card);
  player.position = { ...card.spawn };
  for (let elapsed = 0; elapsed < PICKUP_HOLD_MS; elapsed += 20) stepArena(state);
  assert.equal(player.carryId, card.id);
  player.position = { ...BASES[player.slot] };
  stepArena(state);
  assert.equal(player.correct > 0, true);
}

test("map card spawns stay fixed during movement, waiting, and timed decoy renewal in every mode", () => {
  for (const mode of modes) {
    const state = createNetworkArena([0, 1], 120_000, () => 0.413, { mode, difficulty: "medium" });
    state.vehicles = [];
    finishCountdown(state);
    const before = spawnSnapshot(state);
    if (mode === "word") {
      const player = state.players[0];
      for (let elapsed = 0; elapsed < 100; elapsed += 20) stepArena(state, { [player.slot]: { x: 1, y: 0 } });
      assert.notDeepEqual(player.position, BASES[player.slot], "movement was simulated");
    }
    for (let elapsed = 0; elapsed < 24_000; elapsed += 20) stepArena(state);
    assert.deepEqual(spawnSnapshot(state), before, `${mode} keeps every map card spawn immutable`);
    const snapshot = makeMatchFrame(state, state.players[0].slot);
    assert.deepEqual(snapshot.cards.map(({ id, spawn, location }) => ({ id,
      x: location.kind === "ground" ? location.position.x : spawn.x,
      y: location.kind === "ground" ? location.position.y : spawn.y })), before,
      `${mode} publishes the same card positions to clients`);
  }
});

test("one player's completed target relocates only that player's cards into fresh regions", () => {
  const state = createNetworkArena([0, 1, 2], 120_000, () => 0.527,
    { mode: "word", difficulty: "medium" });
  state.vehicles = [];
  finishCountdown(state);
  const first = state.players[0];
  const oldFirst = new Map(state.cards.filter((card) => card.targetSlot === first.slot)
    .map((card) => [card.id, cardPlacementRegion(card.spawn)]));
  const before = spawnSnapshot(state);
  deliverPersonalTarget(state, first);
  const firstIds = new Set(state.cards.filter((card) => card.targetSlot === first.slot).map((card) => card.id));
  for (const card of state.cards.filter((entry) => !firstIds.has(entry.id))) {
    const previous = before.find((entry) => entry.id === card.id);
    assert.deepEqual(card.spawn, { x: previous.x, y: previous.y }, `unrelated card ${card.id} remains fixed`);
  }
  for (const card of state.cards.filter((entry) => entry.targetSlot === first.slot)) {
    assert.notEqual(cardPlacementRegion(card.spawn), oldFirst.get(card.id), `target ${card.id} changes region`);
  }
  assertBoardSafe(state, "word", 14);
  assertCardsStayOutsideBaseSafety(state);
  assertTargetDistanceBand(state);

  const afterFirst = spawnSnapshot(state);
  const second = state.players[1];
  deliverPersonalTarget(state, second);
  const secondIds = new Set(state.cards.filter((entry) => entry.targetSlot === second.slot).map((entry) => entry.id));
  for (const card of state.cards.filter((entry) => !secondIds.has(entry.id))) {
    const previous = afterFirst.find((entry) => entry.id === card.id);
    assert.deepEqual(card.spawn, { x: previous.x, y: previous.y }, `player 1 score leaves card ${card.id} fixed`);
  }
  assertBoardSafe(state, "word", 14);
  assertCardsStayOutsideBaseSafety(state);
});

test("single-player target refresh changes target region without moving the map", () => {
  const state = createArena([1], () => 0.381, { mode: "word", difficulty: "easy" });
  state.vehicles = [];
  finishCountdown(state);
  const previousTarget = state.target;
  const previousCard = state.cards.find((card) => card.word === previousTarget);
  assert.ok(previousCard);
  const oldRegion = cardPlacementRegion(previousCard.spawn);
  const before = spawnSnapshot(state);
  const player = state.players[0];
  player.position = { ...previousCard.spawn };
  for (let elapsed = 0; elapsed < PICKUP_HOLD_MS; elapsed += 20) stepArena(state);
  player.position = { ...BASES[player.slot] };
  stepArena(state);
  for (let elapsed = 0; elapsed < 1_000; elapsed += 20) stepArena(state);
  const nextCard = state.cards.find((card) => card.word === state.target);
  assert.ok(nextCard);
  assert.notEqual(cardPlacementRegion(nextCard.spawn), oldRegion);
  assert.deepEqual(spawnSnapshot(state), before);
  assertBoardSafe(state, "word", 8);
  assertCardsStayOutsideBaseSafety(state);
});
