import assert from "node:assert/strict";
import test from "node:test";
import { COUNTDOWN_MS, PICKUP_HOLD_MS, RESPAWN_MS, createArena, createNetworkArena, startArena, stepArena } from "../src/lib/zihin-arenasi/simulation.ts";
import { ARENA_CARD_BASE_FONT_PX, layoutArenaCard } from "../src/lib/zihin-arenasi/card-layout.ts";
import { arenaCardFootprint, isArenaCardPositionClear } from "../src/lib/zihin-arenasi/card-placement.ts";
import { BASES, PLAYER_RADIUS, SOLIDS, WORLD } from "../src/lib/zihin-arenasi/neon-city.ts";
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

function assertPersonalCardsStayReachable(state) {
  for (const player of state.players) {
    for (const card of state.cards.filter((entry) => entry.targetSlot === player.slot || entry.decoySlot === player.slot)) {
      assert.ok(Math.hypot(card.spawn.x - BASES[player.slot].x, card.spawn.y - BASES[player.slot].y) <= 150,
        `slot ${player.slot} personal card remains nearby`);
    }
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
        if (mode === "attention") assertAttentionKeepsNearAndFarChoices(solo);
        const network = createNetworkArena(slots, 120_000, random, settings);
        assertBoardSafe(network, mode, 20);
        assertPersonalCardsStayReachable(network);
        if (mode === "attention") assertAttentionKeepsNearAndFarChoices(network);
      }
    }
  }
  assert.equal(ARENA_CARD_BASE_FONT_PX, 18);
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
