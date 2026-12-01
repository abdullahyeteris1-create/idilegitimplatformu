import { BASE_RADIUS, BASES, CARD_SPAWNS, PLAYER_RADIUS, ROAD, SOLIDS, trafficForDifficulty, VEHICLE_SIZE, WORLD, type BaseSlot, type Point, type Rect, type TrafficRoute } from "./neon-city";
import { drawReplacement, drawWords, shuffle, WORD_GROUPS } from "./words";
import { DEFAULT_ARENA_SETTINGS, DIFFICULTY_RULES, acceptsMemoryDelivery, attentionDecoys, isMemoryMode, makeAttentionTarget, makeMemoryTask, type ArenaSettings, type MemoryTask } from "./modes";
import { ARENA_WORDS, drawVocabularyBoard, selectVocabularyDecoy } from "./word-content";
import { arenaCardFootprint, findArenaCardPosition, placeArenaCards } from "./card-placement";

export const TICK_MS = 20;
export const COUNTDOWN_MS = 3000;
export const MATCH_MS = 120_000;
export const RECOVERY_MS = 900;
export const RESPAWN_MS = 1600;
export const PICKUP_HOLD_MS = 500;
const ROUND_PAUSE_MS = 900;
const DROP_PICKUP_DELAY_MS = 620;
export const DROP_RETURN_MS = 10_000;
export const CARD_REFRESH_MS = 13_000;
const PLAYER_SPEED = 230;
const PICKUP_RADIUS = 26;
const TRAFFIC_PADDING = 55;

export type ArenaPhase = "ready" | "countdown" | "playing" | "finished";
export type ArenaInput = Point;
export type ArenaInputs = Readonly<Partial<Record<BaseSlot, ArenaInput>>>;
export type ArenaEvent = {
  type: "pickup" | "drop" | "hit" | "correct" | "wrong";
  slot: BaseSlot;
  position: Point;
  cardId?: number;
  cardPosition?: Point;
  points?: number;
  taskCompleted?: boolean;
};
export type ArenaPlayer = {
  slot: BaseSlot;
  position: Point;
  facing: Point;
  moving: boolean;
  carryId: number | null;
  pickupCardId: number | null;
  pickupProgressMs: number;
  recoverUntil: number;
  score: number;
  correct: number;
  wrong: number;
  target?: string;
  online?: boolean;
  task?: MemoryTask;
  targetHistory?: string[];
  completedTasks?: number;
  longestTask?: number;
};
type CardLocation =
  | { kind: "ground"; position: Point; availableAt: number; returnAt?: number }
  | { kind: "carried"; slot: BaseSlot }
  | { kind: "respawning"; readyAt: number };
export type ArenaCard = {
  id: number; word: string; spawn: Point; refreshAt: number; location: CardLocation;
  targetSlot?: BaseSlot; reserved?: boolean; memoryWord?: boolean; decoySlot?: BaseSlot;
};
export type ArenaVehicle = { position: Point; direction: 1 | -1; color: number };
export type ArenaState = {
  phase: ArenaPhase;
  phaseMs: number;
  elapsedMs: number;
  durationMs: number;
  settings: ArenaSettings;
  target: string;
  nextRoundAt: number | null;
  remainingTargets: string[];
  recentDecoys: string[];
  randomSeed: number;
  trafficRoutes: readonly TrafficRoute[];
  players: ArenaPlayer[];
  cards: ArenaCard[];
  vehicles: ArenaVehicle[];
};

export function createArena(slots: readonly BaseSlot[] = [1], random = Math.random, settings = DEFAULT_ARENA_SETTINGS): ArenaState {
  const { target, words } = settings.mode === "word"
    ? drawWords(CARD_SPAWNS.length, random, undefined, DIFFICULTY_RULES[settings.difficulty].closeDecoys)
    : { target: "", words: CARD_SPAWNS.map(() => "") };
  const randomSeed = Math.floor(random() * 0x100000000);
  const trafficRoutes = trafficForDifficulty(settings.difficulty, randomSeed);
  const state: ArenaState = {
    phase: "ready", phaseMs: 0, elapsedMs: 0, durationMs: MATCH_MS, target, settings: { ...settings },
    nextRoundAt: null,
    remainingTargets: settings.mode === "word" ? shuffle(ARENA_WORDS.filter((word) => word !== target), random) : [],
    recentDecoys: [],
    randomSeed,
    trafficRoutes,
    players: [...new Set(slots)].sort((a, b) => a - b).map((slot) => ({
      slot, position: { x: BASES[slot].x, y: BASES[slot].y },
      facing: { x: 0, y: 1 }, moving: false, carryId: null, pickupCardId: null, pickupProgressMs: 0,
      recoverUntil: 0, score: 0, correct: 0, wrong: 0,
    })),
    cards: words.map((word, id) => makeCard(id, word, CARD_SPAWNS[id])),
    vehicles: trafficRoutes.map((vehicle) => ({ position: { x: vehicle.start, y: vehicle.y }, color: vehicle.color, direction: vehicle.direction })),
  };
  if (isMemoryMode(settings.mode)) prepareMemoryBoard(state);
  if (settings.mode === "attention") prepareAttentionBoard(state);
  relayoutSpawnCards(state);
  return state;
}

function makeCard(id: number, word: string, spawn: Point): ArenaCard {
  return { id, word, spawn, refreshAt: CARD_REFRESH_MS + id * 1150, location: { kind: "ground", position: spawn, availableAt: 0 } };
}

function baseCardPosition(slot: BaseSlot, near: boolean, stagger = false): Point {
  const { x, y } = BASES[slot];
  const side = x > 700 ? -1 : 1;
  const offset = x === 560 ? (near ? -50 : 50) : (near ? -32 : 76);
  const cardY = stagger ? y + (near ? (y < ROAD.center ? 61 : -61) : 0)
    : y < ROAD.center ? 154 : 545;
  return { x: x + side * offset, y: cardY };
}

function prepareMemoryBoard(state: ArenaState) {
  const random = () => roll(state);
  const words = shuffle(ARENA_WORDS, random).slice(0, 16);
  const spawns = shuffle([...CARD_SPAWNS, ...BASES.flatMap((_, index) => [
    baseCardPosition(index as BaseSlot, true, true), baseCardPosition(index as BaseSlot, false, true),
  ])], random);
  const used = new Set(words);
  const catalogue = spawns.map((spawn, id) => {
    const anchor = words[Math.floor(random() * words.length)];
    const word = words[id] ?? selectVocabularyDecoy(anchor, used, random)!;
    used.add(word);
    return { word, spawn, memoryWord: id < words.length };
  });
  state.cards = shuffle(catalogue, random).map(({ word, spawn, memoryWord }, id) => ({ ...makeCard(id, word, spawn), memoryWord }));
  state.players.forEach((player) => assignMemoryTask(state, player));
}

function assignMemoryTask(state: ArenaState, player: ArenaPlayer) {
  const home = BASES[player.slot];
  const words = state.cards.filter((card) => card.memoryWord)
    .sort((a, b) => distanceSquared(a.spawn, home) - distanceSquared(b.spawn, home))
    .map((card) => card.word);
  player.task = makeMemoryTask(state.settings, player.task, words, state.elapsedMs, () => roll(state));
}

function prepareAttentionBoard(state: ArenaState) {
  for (const player of state.players) {
    player.target = nextAttentionTarget(state, player);
    const id = state.cards.length;
    const near = roll(state) < 0.5;
    state.cards.push({ ...makeCard(id, player.target, baseCardPosition(player.slot, near, true)), targetSlot: player.slot, reserved: true });
    state.cards.push({ ...makeCard(id + 1, "", baseCardPosition(player.slot, !near, true)), decoySlot: player.slot });
  }
  state.cards.forEach((card) => { if (card.targetSlot === undefined) renewDecoy(state, card); });
}

export function createNetworkArena(slots: readonly BaseSlot[], durationMs: number, random = Math.random, settings = DEFAULT_ARENA_SETTINGS): ArenaState {
  const state = createArena(slots, random, settings);
  state.durationMs = durationMs;
  state.players.forEach((player) => { player.online = true; });
  if (settings.mode !== "word") return state;
  state.remainingTargets = shuffle(ARENA_WORDS, random);
  for (const player of state.players) {
    player.target = nextTarget(state);
    for (const reserved of [true, false]) {
      const id = state.cards.length;
      state.cards.push({ ...makeCard(id, player.target, baseCardPosition(player.slot, reserved)), targetSlot: player.slot, reserved });
    }
  }
  state.cards.forEach((card) => { if (card.targetSlot === undefined) renewDecoy(state, card); });
  relayoutSpawnCards(state);
  return state;
}

export function startArena(state: ArenaState) {
  if (state.phase === "ready") state.phase = "countdown";
}

function distanceSquared(first: Point, second: Point): number {
  return (first.x - second.x) ** 2 + (first.y - second.y) ** 2;
}

function circleTouchesRect(point: Point, radius: number, rect: Rect): boolean {
  const x = Math.max(rect.x, Math.min(point.x, rect.x + rect.width));
  const y = Math.max(rect.y, Math.min(point.y, rect.y + rect.height));
  return distanceSquared(point, { x, y }) < radius ** 2;
}

export function applyArenaMovement(player: ArenaPlayer, input: ArenaInput | undefined, tickMs: number) {
  const x = input?.x ?? 0;
  const y = input?.y ?? 0;
  const length = Math.hypot(x, y);
  player.moving = false;
  if (!Number.isFinite(length) || length < 0.01) return;
  const speed = PLAYER_SPEED * tickMs / 1000 / Math.max(1, length);
  let position = player.position;
  const nextX = { x: clampToWorld(position.x + x * speed, WORLD.width), y: position.y };
  if (!SOLIDS.some((solid) => circleTouchesRect(nextX, PLAYER_RADIUS, solid))) position = nextX;
  const nextY = { x: position.x, y: clampToWorld(position.y + y * speed, WORLD.height) };
  if (!SOLIDS.some((solid) => circleTouchesRect(nextY, PLAYER_RADIUS, solid))) position = nextY;
  player.moving = distanceSquared(position, player.position) > 0;
  player.position = position;
  player.facing = { x: x / length, y: y / length };
}

function clampToWorld(value: number, limit: number): number {
  return Math.max(PLAYER_RADIUS, Math.min(value, limit - PLAYER_RADIUS));
}

function updateTraffic(state: ArenaState) {
  const span = WORLD.width + 2 * TRAFFIC_PADDING;
  state.vehicles.forEach((vehicle, index) => {
    const route = state.trafficRoutes[index];
    const offset = route.start + TRAFFIC_PADDING + route.speed * route.direction * state.elapsedMs / 1000;
    vehicle.position.x = ((offset % span) + span) % span - TRAFFIC_PADDING;
  });
}

function roll(state: ArenaState): number {
  state.randomSeed = (Math.imul(state.randomSeed, 1664525) + 1013904223) >>> 0;
  return state.randomSeed / 0x100000000;
}

function nextTarget(state: ArenaState): string {
  const active = new Set(state.players.map((player) => player.target));
  let index = state.remainingTargets.findIndex((word) => !active.has(word));
  if (index === -1) {
    state.remainingTargets = shuffle(ARENA_WORDS.filter((word) => !active.has(word)), () => roll(state));
    index = 0;
  }
  return state.remainingTargets.splice(index, 1)[0];
}

function nextAttentionTarget(state: ArenaState, player: ArenaPlayer) {
  const excluded = new Set([...state.cards.map((card) => card.word), ...player.targetHistory ?? []]);
  const target = makeAttentionTarget(DIFFICULTY_RULES[state.settings.difficulty].codeLength, excluded, () => roll(state));
  player.targetHistory = [target, ...player.targetHistory ?? []].slice(0, 8);
  return target;
}

function isCardNearPlayer(state: ArenaState, position: Point, distance: number) {
  return state.players.some((player) => distanceSquared(player.position, position) < distance ** 2);
}

function returnToSpawn(state: ArenaState, card: ArenaCard) {
  card.location = { kind: "ground", position: card.spawn, availableAt: state.elapsedMs };
  card.refreshAt = state.elapsedMs + CARD_REFRESH_MS;
}

function relayoutSpawnCards(state: ArenaState) {
  const fixed = state.cards.flatMap((card) => card.location.kind === "ground" && card.location.returnAt !== undefined
    ? [{ point: card.location.position, footprint: arenaCardFootprint(card.word) }] : []);
  const positions = placeArenaCards(state.cards.map((card) => {
    const slot = card.targetSlot ?? card.decoySlot;
    return { id: card.id, text: card.word, preferred: card.spawn,
      ...(slot === undefined ? {} : { priority: 1, maxDistance: 150, limitPoint: BASES[slot],
        ...(state.settings.mode === "word" ? { rankPoint: BASES[slot] } : {}) }) };
  }), fixed);
  for (const card of state.cards) {
    const previous = card.spawn;
    const next = positions.get(card.id);
    if (!next) continue;
    card.spawn = next;
    if (card.location.kind === "ground" && card.location.returnAt === undefined
      && card.location.position.x === previous.x && card.location.position.y === previous.y) {
      card.location = { ...card.location, position: next };
    }
  }
}

function renewDecoy(state: ArenaState, card: ArenaCard) {
  const targets = state.players.flatMap((player) => player.target ? [player.target] : []);
  if (!targets.length && card.word === state.target) return;
  const recent = [card.word, ...state.recentDecoys];
  const target = targets.length ? targets[Math.floor(roll(state) * targets.length)] : state.target;
  const unavailable = [...targets, ...state.cards.map((current) => current.word)];
  const random = () => roll(state);
  let word: string | undefined;
  if (isMemoryMode(state.settings.mode)) {
    if (card.memoryWord) return;
    const anchors = state.cards.filter((entry) => entry.memoryWord);
    word = selectVocabularyDecoy(anchors[Math.floor(random() * anchors.length)].word, new Set([...unavailable, ...recent]), random);
  } else if (state.settings.mode === "attention") {
    const anchor = state.players.find((player) => player.slot === card.decoySlot)?.target ?? target;
    const excluded = new Set([...unavailable, ...recent]);
    const similar = attentionDecoys(anchor).filter((value) => !excluded.has(value));
    const choices = similar.length ? similar : attentionDecoys(anchor, true).filter((value) => !unavailable.includes(value));
    word = choices[Math.floor(random() * choices.length)];
  } else {
    const similarChance = DIFFICULTY_RULES[state.settings.difficulty].similarDecoyChance;
    if (WORD_GROUPS.some((group) => group.target === target)) word = drawReplacement(target, unavailable, recent, random, similarChance);
    word ??= selectVocabularyDecoy(target, new Set([target, ...unavailable, ...recent]), random, random() < similarChance);
  }
  if (word) {
    state.recentDecoys = recent.slice(0, 8);
    card.word = word;
  }
}

function updateCards(state: ArenaState) {
  if (state.nextRoundAt !== null && state.elapsedMs >= state.nextRoundAt
    && state.players.every((player) => player.carryId === null)) {
    const previousTarget = state.target;
    if (!state.remainingTargets.length) {
      state.remainingTargets = shuffle(ARENA_WORDS.filter((word) => word !== previousTarget), () => roll(state));
    }
    state.target = state.remainingTargets.shift()!;
    state.players.forEach((player) => { player.pickupCardId = null; player.pickupProgressMs = 0; });
    const closeDecoys = DIFFICULTY_RULES[state.settings.difficulty].closeDecoys;
    const random = () => roll(state);
    const words = WORD_GROUPS.some((group) => group.target === state.target)
      ? drawWords(state.cards.length, random, state.target, closeDecoys).words
      : drawVocabularyBoard(state.cards.length, state.target, closeDecoys, random);
    state.nextRoundAt = null;
    state.recentDecoys = [];
    state.cards.forEach((card) => {
      card.word = words[card.id];
      returnToSpawn(state, card);
      card.refreshAt += card.id * 1150;
    });
    relayoutSpawnCards(state);
    return;
  }

  let boardChanged = false;
  for (const card of state.cards) {
    const location = card.location;
    if (location.kind === "respawning" && location.readyAt <= state.elapsedMs) {
      if (card.targetSlot !== undefined) {
        const nextWord = state.players.find((player) => player.slot === card.targetSlot)!.target!;
        boardChanged ||= card.word !== nextWord;
        card.word = nextWord;
      } else {
        if (card.word === state.target && state.nextRoundAt !== null) continue;
        renewDecoy(state, card);
        boardChanged = true;
      }
      returnToSpawn(state, card);
    } else if (location.kind === "ground") {
      if (location.returnAt !== undefined) {
        if (location.returnAt <= state.elapsedMs) {
          if (card.targetSlot !== undefined) card.word = state.players.find((player) => player.slot === card.targetSlot)!.target!;
          returnToSpawn(state, card);
        }
      } else if (card.targetSlot === undefined && !card.memoryWord && card.refreshAt <= state.elapsedMs && !isCardNearPlayer(state, location.position, 66)) {
        renewDecoy(state, card);
        boardChanged = true;
        card.refreshAt = state.elapsedMs + CARD_REFRESH_MS;
      }
    }
  }
  if (boardChanged) relayoutSpawnCards(state);
}

function safeDropPosition(state: ArenaState, card: ArenaCard, impact: Point): Point {
  const bank = impact.y < ROAD.center ? ROAD.top - 28 : ROAD.bottom + 28;
  const occupied = state.cards.filter((entry) => entry.id !== card.id && entry.location.kind === "ground")
    .map((entry) => ({ point: entry.location.kind === "ground" ? entry.location.position : entry.spawn, footprint: arenaCardFootprint(entry.word) }));
  const offRoad = (point: Point) => point.y < ROAD.top || point.y > ROAD.bottom;
  return findArenaCardPosition({ x: impact.x, y: bank }, card.word, occupied, offRoad)
    ?? findArenaCardPosition(card.spawn, card.word, occupied, offRoad) ?? card.spawn;
}

function dropCard(state: ArenaState, player: ArenaPlayer, card: ArenaCard, events: ArenaEvent[]) {
  const position = safeDropPosition(state, card, player.position);
  card.location = { kind: "ground", position, availableAt: state.elapsedMs + DROP_PICKUP_DELAY_MS, returnAt: state.elapsedMs + DROP_RETURN_MS };
  player.carryId = null;
  player.pickupCardId = null;
  player.pickupProgressMs = 0;
  events.push({ type: "drop", slot: player.slot, position: player.position, cardId: card.id, cardPosition: position });
}

export function disconnectArenaPlayer(state: ArenaState, slot: BaseSlot, events: ArenaEvent[]) {
  const player = state.players.find((entry) => entry.slot === slot);
  if (!player) return;
  player.online = false;
  player.moving = false;
  player.pickupCardId = null;
  player.pickupProgressMs = 0;
  if (state.phase === "playing" && player.carryId !== null) dropCard(state, player, state.cards[player.carryId], events);
}

function updatePlayer(state: ArenaState, player: ArenaPlayer, input: ArenaInput | undefined, events: ArenaEvent[], tickMs: number) {
  player.moving = false;
  const resetPickup = () => { player.pickupCardId = null; player.pickupProgressMs = 0; };
  if (player.online === false || player.recoverUntil > state.elapsedMs || (player.task && player.task.revealUntil > state.elapsedMs)) {
    resetPickup();
    return;
  }
  applyArenaMovement(player, input, tickMs);
  const carHit = state.vehicles.some(({ position }) => circleTouchesRect(player.position, PLAYER_RADIUS, {
    x: position.x - VEHICLE_SIZE.width / 2, y: position.y - VEHICLE_SIZE.height / 2, ...VEHICLE_SIZE,
  }));
  const carried = player.carryId === null ? undefined : state.cards[player.carryId];
  if (carHit) {
    resetPickup();
    player.recoverUntil = state.elapsedMs + RECOVERY_MS;
    player.moving = false;
    if (carried) dropCard(state, player, carried, events);
    else events.push({ type: "hit", slot: player.slot, position: player.position });
    return;
  }
  if (carried) {
    resetPickup();
    if (distanceSquared(player.position, BASES[player.slot]) > BASE_RADIUS ** 2) return;
    const correct = player.task ? acceptsMemoryDelivery(state.settings.mode, player.task, carried.word)
      : carried.word === (player.target ?? state.target);
    const previousScore = player.score;
    player.score = Math.max(0, previousScore + (correct ? 100 : -25));
    let taskCompleted = false;
    if (correct) {
      player.correct++;
      if (player.task) {
        player.task.delivered.push(carried.word);
        taskCompleted = player.task.delivered.length === player.task.words.length;
        if (taskCompleted) {
          player.longestTask = Math.max(player.longestTask ?? 0, player.task.words.length);
          assignMemoryTask(state, player);
        }
      } else if (player.target) {
        taskCompleted = true;
        player.target = state.settings.mode === "attention" ? nextAttentionTarget(state, player) : nextTarget(state);
        state.cards.forEach((card) => {
          if (card.targetSlot === player.slot && card.location.kind === "ground") card.word = player.target!;
          if (card.decoySlot === player.slot) card.refreshAt = state.elapsedMs;
        });
        relayoutSpawnCards(state);
      } else {
        taskCompleted = true;
        state.nextRoundAt = state.elapsedMs + ROUND_PAUSE_MS;
      }
      if (taskCompleted) player.completedTasks = (player.completedTasks ?? 0) + 1;
    } else player.wrong++;
    carried.location = { kind: "respawning", readyAt: state.elapsedMs + RESPAWN_MS };
    player.carryId = null;
    events.push({
      type: correct ? "correct" : "wrong", slot: player.slot, position: player.position, points: player.score - previousScore,
      ...(taskCompleted && player.task ? { taskCompleted } : {}),
    });
    return;
  }
  let nearby: ArenaCard | undefined;
  let bestDistance = PICKUP_RADIUS ** 2;
  for (const card of state.cards) {
    if (card.reserved && card.targetSlot !== player.slot) continue;
    const location = card.location;
    if (location.kind !== "ground" || location.availableAt > state.elapsedMs) continue;
    const distance = distanceSquared(player.position, location.position);
    if (distance > bestDistance || (nearby && distance === bestDistance)) continue;
    nearby = card;
    bestDistance = distance;
  }
  if (!nearby) { resetPickup(); return; }
  if (player.pickupCardId !== nearby.id) {
    player.pickupCardId = nearby.id;
    player.pickupProgressMs = 0;
  }
  player.pickupProgressMs = Math.min(PICKUP_HOLD_MS, player.pickupProgressMs + tickMs);
  if (player.pickupProgressMs < PICKUP_HOLD_MS) return;
  nearby.location = { kind: "carried", slot: player.slot };
  player.carryId = nearby.id;
  resetPickup();
  events.push({ type: "pickup", slot: player.slot, position: player.position });
}

/** Advances one fixed simulation tick. Rendering and elapsed wall time are caller concerns. */
export function stepArena(state: ArenaState, inputs: ArenaInputs = {}, events: ArenaEvent[] = [], tickMs = TICK_MS) {
  if (state.phase === "countdown") {
    state.phaseMs += tickMs;
    if (state.phaseMs >= COUNTDOWN_MS) {
      state.phase = "playing";
      state.phaseMs = 0;
    }
    return;
  }
  if (state.phase !== "playing") return;
  state.elapsedMs = Math.min(state.durationMs, state.elapsedMs + tickMs);
  if (state.elapsedMs === state.durationMs) {
    state.phase = "finished";
    state.players.forEach((player) => {
      player.moving = false;
      player.pickupCardId = null;
      player.pickupProgressMs = 0;
    });
    return;
  }
  updateTraffic(state);
  updateCards(state);
  for (const player of state.players) updatePlayer(state, player, inputs[player.slot], events, tickMs);
}
