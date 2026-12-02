import { BASE_RADIUS, BASES, CARD_REGION_ANCHORS, CARD_SPAWNS, PLAYER_RADIUS, ROAD, SOLIDS, trafficForDifficulty, VEHICLE_SIZE, WORLD, type BaseSlot, type Point, type Rect, type TrafficRoute } from "./neon-city";
import { drawReplacement, drawWords, shuffle, WORD_GROUPS } from "./words";
import { DEFAULT_ARENA_SETTINGS, DIFFICULTY_RULES, acceptsMemoryDelivery, attentionDecoys, isMemoryMode, makeAttentionTarget, makeMemoryTask, type ArenaSettings, type MemoryTask } from "./modes";
import { ARENA_WORDS, drawVocabularyBoard, selectVocabularyDecoy } from "./word-content";
import { arenaCardFootprint, arenaRoundTripDistance, arenaWalkDistance, cardPlacementRegion, findArenaCardPosition, isArenaCardPositionClear, placeArenaCards } from "./card-placement";

const WIDEST_WORD_CARD = [...ARENA_WORDS, ...WORD_GROUPS.map((group) => group.target), "KAPLUMBAĞA"]
  .reduce((widest, word) => arenaCardFootprint(word).width > arenaCardFootprint(widest).width ? word : widest, "KAPLUMBAĞA");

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
  targetSpawnEpoch?: number;
  targetRegionHistory?: number[];
  targetRegionStart?: number;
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
      targetSpawnEpoch: 0, targetRegionHistory: [],
    })),
    cards: words.map((word, id) => makeCard(id, word, CARD_SPAWNS[id])),
    vehicles: trafficRoutes.map((vehicle) => ({ position: { x: vehicle.start, y: vehicle.y }, color: vehicle.color, direction: vehicle.direction })),
  };
  if (isMemoryMode(settings.mode)) prepareMemoryBoard(state);
  if (settings.mode === "attention") prepareAttentionBoard(state);
  placeInitialSpawnCards(state);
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
    CARD_REGION_ANCHORS[(index * 2) % CARD_REGION_ANCHORS.length],
    CARD_REGION_ANCHORS[(index * 2 + 1) % CARD_REGION_ANCHORS.length],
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
  state.players.forEach((player) => { player.target = nextTarget(state); });
  assignBalancedInitialTargetRegions(state);
  for (const player of state.players) {
    const target = player.target;
    if (!target) throw new Error(`Player target was not initialized for slot ${player.slot}.`);
    for (const reserved of [true, false]) {
      const id = state.cards.length;
      state.cards.push({ ...makeCard(id, target, baseCardPosition(player.slot, reserved)), targetSlot: player.slot, reserved });
    }
  }
  state.cards.forEach((card) => { if (card.targetSlot === undefined) renewDecoy(state, card); });
  placeInitialSpawnCards(state);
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

const TARGET_DISTANCE_BY_DIFFICULTY = {
  easy: { min: 170, max: 520 },
  medium: { min: 235, max: 640 },
  hard: { min: 300, max: 850 },
} as const;

function targetRegion(player: ArenaPlayer, card: ArenaCard): number {
  return ((player.targetRegionStart ?? 0) + (card.reserved ? 0 : 1)) % CARD_REGION_ANCHORS.length;
}

type TargetRegionOption = { first: number; regions: number[]; route: number; preference: number; jitter: number };

function targetRegionOptions(state: ArenaState, player: ArenaPlayer): TargetRegionOption[] {
  const pairCount = CARD_REGION_ANCHORS.length / 2;
  const recent = new Set(player.targetRegionHistory ?? []);
  const distanceBand = TARGET_DISTANCE_BY_DIFFICULTY[state.settings.difficulty];
  const idealRoute = distanceBand.min + distanceBand.max;
  const options = Array.from({ length: pairCount }, (_, pair) => pair * 2).map((first) => {
    const firstRoute = arenaRoundTripDistance(BASES[player.slot], CARD_REGION_ANCHORS[first]);
    const secondRoute = arenaRoundTripDistance(BASES[player.slot], CARD_REGION_ANCHORS[first + 1]);
    const route = firstRoute === undefined || secondRoute === undefined
      ? Number.POSITIVE_INFINITY : (firstRoute + secondRoute) / 2;
    return { first, regions: [first, first + 1], route,
      preference: Math.abs(route - idealRoute), jitter: roll(state) * 12 };
  }).filter((option) => Number.isFinite(option.route));
  const fresh = options.filter(({ first }) => !recent.has(first) && !recent.has(first + 1));
  return (fresh.length ? fresh : options).sort((a, b) => a.preference + a.jitter - b.preference - b.jitter || a.first - b.first).slice(0, 5);
}

function chooseTargetRegion(state: ArenaState, player: ArenaPlayer) {
  const options = targetRegionOptions(state, player);
  const peers = state.players.filter((entry) => entry.slot !== player.slot).flatMap((peer) => {
    const card = state.cards.find((entry) => entry.targetSlot === peer.slot && entry.reserved);
    if (!card) return [];
    const route = arenaRoundTripDistance(BASES[peer.slot], card.spawn);
    return route === undefined ? [] : [{ route, regions: state.cards.filter((entry) => entry.targetSlot === peer.slot)
      .map((entry) => cardPlacementRegion(entry.spawn)) }];
  });
  const idealRoute = TARGET_DISTANCE_BY_DIFFICULTY[state.settings.difficulty].min
    + TARGET_DISTANCE_BY_DIFFICULTY[state.settings.difficulty].max;
  const ranked = options.map((option) => {
    const routes = [...peers.map((peer) => peer.route), option.route];
    const spread = Math.max(...routes) - Math.min(...routes);
    const mean = routes.reduce((sum, route) => sum + route, 0) / routes.length;
    const regionOverlap = option.regions.reduce((count, region) => count
      + (peers.some((peer) => peer.regions.includes(region)) ? 1 : 0), 0);
    return { ...option, score: spread + Math.abs(mean - idealRoute) * 0.35 + regionOverlap * 180 + option.jitter };
  }).sort((a, b) => a.score - b.score || a.first - b.first);
  return ranked[0]?.first ?? 0;
}

function assignBalancedInitialTargetRegions(state: ArenaState) {
  const options = state.players.map((player) => targetRegionOptions(state, player));
  const band = TARGET_DISTANCE_BY_DIFFICULTY[state.settings.difficulty];
  const idealRoute = band.min + band.max;
  const selected: TargetRegionOption[] = [];
  let bestScore = Number.POSITIVE_INFINITY;
  let best: TargetRegionOption[] = [];
  const visit = (index: number) => {
    if (index === state.players.length) {
      const routes = selected.map((option) => option.route);
      const mean = routes.reduce((sum, route) => sum + route, 0) / routes.length;
      let overlaps = 0;
      for (let i = 0; i < selected.length; i++) for (let j = 0; j < i; j++) {
        if (selected[i].regions.some((region) => selected[j].regions.includes(region))) overlaps++;
      }
      const score = Math.max(...routes) - Math.min(...routes)
        + Math.abs(mean - idealRoute) * 0.35 + overlaps * 180
        + selected.reduce((sum, option) => sum + option.preference * 0.1 + option.jitter, 0);
      if (score < bestScore) { bestScore = score; best = [...selected]; }
      return;
    }
    for (const option of options[index]) { selected.push(option); visit(index + 1); selected.pop(); }
  };
  visit(0);
  state.players.forEach((player, index) => { player.targetRegionStart = best[index]?.first ?? 0; });
}

function rememberTargetRegions(state: ArenaState, player: ArenaPlayer) {
  const oldRegions = state.cards.filter((card) => card.targetSlot === player.slot)
    .map((card) => cardPlacementRegion(card.spawn));
  player.targetRegionHistory = [...player.targetRegionHistory ?? [], ...oldRegions].slice(-4);
  player.targetSpawnEpoch = (player.targetSpawnEpoch ?? 0) + 1;
  player.targetRegionStart = chooseTargetRegion(state, player);
}

function nextGlobalTargetCard(state: ArenaState, previousTarget: string, nextTarget: string) {
  const player = state.players[0];
  const previous = state.cards.find((card) => card.word === previousTarget);
  const previousRegion = previous ? cardPlacementRegion(previous.spawn) : undefined;
  if (previousRegion !== undefined) {
    player.targetRegionHistory = [...player.targetRegionHistory ?? [], previousRegion].slice(-4);
  }
  const history = new Set(player.targetRegionHistory ?? []);
  const routes = state.cards.filter((card) => cardTextFitsSpawn(state, card, nextTarget)
    && (card.location.kind === "respawning" || (card.location.kind === "ground" && card.location.returnAt === undefined
      && card.location.position.x === card.spawn.x && card.location.position.y === card.spawn.y)))
    .map((card) => ({ card, region: cardPlacementRegion(card.spawn),
    distance: arenaWalkDistance(BASES[player.slot], card.spawn) }));
  const different = routes.filter(({ region }) => region !== previousRegion);
  const recentFree = different.filter(({ region }) => !history.has(region));
  const band = TARGET_DISTANCE_BY_DIFFICULTY[state.settings.difficulty];
  const routeSafe = (entries: typeof routes) => entries.filter(({ distance }) => distance !== undefined
    && distance >= band.min - 32 && distance <= band.max + 32);
  const candidates = routeSafe(recentFree).length ? routeSafe(recentFree)
    : routeSafe(different).length ? routeSafe(different)
      : recentFree.length ? recentFree : different.length ? different : routes;
  const ideal = (band.min + band.max) / 2;
  const ranked = candidates.map((entry) => ({ ...entry,
    score: Math.abs((entry.distance ?? ideal) - ideal) + roll(state) * 72,
  })).sort((a, b) => a.score - b.score);
  return ranked[Math.floor(roll(state) * Math.min(3, ranked.length))]?.card;
}

function isCardNearPlayer(state: ArenaState, position: Point, distance: number) {
  return state.players.some((player) => distanceSquared(player.position, position) < distance ** 2);
}

function returnToSpawn(state: ArenaState, card: ArenaCard) {
  card.location = { kind: "ground", position: card.spawn, availableAt: state.elapsedMs };
  card.refreshAt = state.elapsedMs + CARD_REFRESH_MS;
}

function targetPlacement(state: ArenaState, player: ArenaPlayer, card: ArenaCard, regionOverride?: number, allowLongTrip = false) {
  const region = regionOverride ?? targetRegion(player, card);
  const distance = TARGET_DISTANCE_BY_DIFFICULTY[state.settings.difficulty];
  const preferred = CARD_REGION_ANCHORS[region];
  return { id: card.id, text: player.target ?? card.word, preferred, rankPoint: preferred, priority: 2,
    limitPoint: BASES[player.slot], minPathDistance: distance.min, preferredRegion: region,
    idealRoundTripDistance: distance.min + distance.max,
    ...(card.reserved && !allowLongTrip ? { maxPathDistance: distance.max } : {}), avoidRegions: player.targetRegionHistory };
}

/** Initial whole-board layout only. Live simulation never recalculates unrelated card positions. */
function placeInitialSpawnCards(state: ArenaState) {
  const fixed = state.cards.flatMap((card) => card.location.kind === "ground" && card.location.returnAt !== undefined
    ? [{ point: card.location.position, footprint: arenaCardFootprint(card.word) }] : []);
  const positions = placeArenaCards(state.cards.map((card) => {
    const slot = card.targetSlot ?? card.decoySlot;
    const wordTarget = state.settings.mode === "word" && card.targetSlot !== undefined;
    const attentionCard = state.settings.mode === "attention" && slot !== undefined;
    const region = wordTarget
      ? targetRegion(state.players.find((player) => player.slot === card.targetSlot)!, card)
      : (card.id * 5 + Math.floor(state.randomSeed % CARD_REGION_ANCHORS.length)) % CARD_REGION_ANCHORS.length;
    const rankPoint = attentionCard ? card.spawn : CARD_REGION_ANCHORS[region];
    const layoutText = state.settings.mode === "word" && !wordTarget && card.id % 2 === 0 ? WIDEST_WORD_CARD : card.word;
    if (!wordTarget) return { id: card.id, text: layoutText, preferred: rankPoint, rankPoint,
      ...(attentionCard ? { priority: 1 } : {}) };
    const player = state.players.find((entry) => entry.slot === card.targetSlot)!;
    return targetPlacement(state, player, card);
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

function placePlayerTargetCards(state: ArenaState, player: ArenaPlayer) {
  const oldTargets = state.cards.filter((card) => card.targetSlot === player.slot);
  if (!oldTargets.length || !player.target) return;
  const targetCard = oldTargets.find((card) => card.reserved) ?? oldTargets[0];
  const oldRegions = new Set(oldTargets.map((card) => cardPlacementRegion(card.spawn)));
  const band = TARGET_DISTANCE_BY_DIFFICULTY[state.settings.difficulty];
  const idealRoute = band.min + band.max;
  const peerRoutes = state.players.filter((peer) => peer.slot !== player.slot).flatMap((peer) => {
    const peerTarget = state.cards.find((card) => card.targetSlot === peer.slot && card.reserved);
    const peerRoute = peerTarget && arenaRoundTripDistance(BASES[peer.slot], peerTarget.spawn);
    return peerRoute === undefined ? [] : [peerRoute];
  });
  const regionOptions = CARD_REGION_ANCHORS.map((anchor, region) => {
    const distance = arenaWalkDistance(BASES[player.slot], anchor) ?? idealRoute / 2;
    const routes = [...peerRoutes, distance * 2];
    const recent = player.targetRegionHistory?.includes(region) ?? false;
    return { region, score: Math.max(...routes) - Math.min(...routes) + Math.abs(distance * 2 - idealRoute) * 0.35
      + (recent ? 1800 : 0) + roll(state) * 12 };
  }).sort((a, b) => a.score - b.score);
  const fixed = state.cards.filter((card) => card.id !== targetCard.id).flatMap((card) => {
    const footprint = arenaCardFootprint(card.word);
    const positions = [{ point: card.spawn, footprint }];
    if (card.location.kind === "ground"
      && (card.location.position.x !== card.spawn.x || card.location.position.y !== card.spawn.y)) {
      positions.push({ point: card.location.position, footprint });
    }
    return positions;
  });
  const originalStart = player.targetRegionStart;
  let position: Point | undefined;
  let allowLongTrip = false;
  for (const passAllowLongTrip of [false, true]) {
    allowLongTrip = passAllowLongTrip;
    for (const option of regionOptions) {
      if (oldRegions.has(option.region)) continue;
      player.targetRegionStart = option.region;
      try {
        const candidate = placeArenaCards([targetPlacement(state, player, targetCard, undefined, allowLongTrip)], fixed).get(targetCard.id);
        if (!candidate || oldRegions.has(cardPlacementRegion(candidate))) continue;
        const route = arenaWalkDistance(BASES[player.slot], candidate);
        const allowedMax = band.max + (allowLongTrip ? 96 : 32);
        if (route === undefined || route < band.min - 32 || route > allowedMax) continue;
        position = candidate;
        break;
      } catch {
        // Continue through other fresh regions; existing cards keep their current coordinates.
      }
    }
    if (position) break;
  }
  let nextTargetCard = targetCard;
  if (!position) {
    const host = state.cards.filter((card) => card.id !== targetCard.id && card.targetSlot === undefined
      && (card.location.kind === "respawning" || (card.location.kind === "ground" && card.location.returnAt === undefined
        && card.location.position.x === card.spawn.x && card.location.position.y === card.spawn.y))
      && !oldRegions.has(cardPlacementRegion(card.spawn))
      && (arenaWalkDistance(BASES[player.slot], card.spawn) ?? -1) >= band.min - 32
      && (arenaWalkDistance(BASES[player.slot], card.spawn) ?? Number.POSITIVE_INFINITY) <= band.max + 160
      && cardTextFitsSpawn(state, card, player.target!))
      .map((card) => {
        const distance = arenaWalkDistance(BASES[player.slot], card.spawn)!;
        const routes = [...peerRoutes, distance * 2];
        return { card, score: Math.max(...routes) - Math.min(...routes) + Math.abs(distance * 2 - idealRoute) * 0.35 + roll(state) * 12 };
      }).sort((a, b) => a.score - b.score)[0]?.card;
    if (!host) { player.targetRegionStart = originalStart; return; }
    nextTargetCard = host;
    position = host.spawn;
  }
  for (const card of oldTargets) {
    card.targetSlot = undefined;
    card.reserved = false;
  }
  nextTargetCard.targetSlot = player.slot;
  nextTargetCard.reserved = true;
  nextTargetCard.word = player.target;
  if (nextTargetCard === targetCard) {
    nextTargetCard.spawn = position;
    if (nextTargetCard.location.kind === "ground") {
      nextTargetCard.location = { kind: "ground", position, availableAt: state.elapsedMs };
    }
  }
  player.targetRegionStart = position ? cardPlacementRegion(position) : originalStart;
}

function cardTextFitsSpawn(state: ArenaState, card: ArenaCard, word: string) {
  const occupied = state.cards.filter((other) => other.id !== card.id).map((other) => ({
    point: other.spawn,
    footprint: arenaCardFootprint(other.word),
  }));
  return isArenaCardPositionClear(card.spawn, arenaCardFootprint(word), occupied);
}

function chooseFittingVocabularyDecoy(state: ArenaState, card: ArenaCard, anchor: string,
  excluded: ReadonlySet<string>, random: () => number, preferSimilar: boolean) {
  const rejected = new Set<string>();
  for (let attempt = 0; attempt < 40; attempt++) {
    const candidate = selectVocabularyDecoy(anchor, new Set([...excluded, ...rejected]), random, preferSimilar);
    if (!candidate) return undefined;
    if (cardTextFitsSpawn(state, card, candidate)) return candidate;
    rejected.add(candidate);
  }
  return undefined;
}

function chooseFittingReplacement(state: ArenaState, card: ArenaCard, target: string,
  unavailable: readonly string[], recent: readonly string[], random: () => number, similarChance: number) {
  const rejected: string[] = [];
  for (let attempt = 0; attempt < 40; attempt++) {
    const candidate = drawReplacement(target, [...unavailable, ...rejected], [...recent, ...rejected], random, similarChance);
    if (!candidate) return undefined;
    if (cardTextFitsSpawn(state, card, candidate)) return candidate;
    rejected.push(candidate);
  }
  return undefined;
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
    const anchor = anchors[Math.floor(random() * anchors.length)]?.word;
    if (anchor) word = chooseFittingVocabularyDecoy(state, card, anchor, new Set([...unavailable, ...recent]), random, false);
  } else if (state.settings.mode === "attention") {
    const anchor = state.players.find((player) => player.slot === card.decoySlot)?.target ?? target;
    const excluded = new Set([...unavailable, ...recent]);
    const similar = attentionDecoys(anchor).filter((value) => !excluded.has(value) && cardTextFitsSpawn(state, card, value));
    const choices = similar.length ? similar : attentionDecoys(anchor, true)
      .filter((value) => !unavailable.includes(value) && cardTextFitsSpawn(state, card, value));
    word = choices[Math.floor(random() * choices.length)];
  } else {
    const similarChance = DIFFICULTY_RULES[state.settings.difficulty].similarDecoyChance;
    if (WORD_GROUPS.some((group) => group.target === target)) {
      word = chooseFittingReplacement(state, card, target, unavailable, recent, random, similarChance);
    }
    word ??= chooseFittingVocabularyDecoy(state, card, target,
      new Set([target, ...unavailable, ...recent]), random, random() < similarChance);
  }
  if (word && cardTextFitsSpawn(state, card, word)) {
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
    const targetCard = nextGlobalTargetCard(state, previousTarget, state.target);
    if (!targetCard) {
      const unavailableTarget = state.target;
      state.target = previousTarget;
      state.remainingTargets.unshift(unavailableTarget);
      state.nextRoundAt = state.elapsedMs + ROUND_PAUSE_MS;
      return;
    }
    const decoys = words.filter((word) => word !== state.target);
    state.nextRoundAt = null;
    state.recentDecoys = [];
    if (targetCard && cardTextFitsSpawn(state, targetCard, state.target)) targetCard.word = state.target;
    for (const card of state.cards) {
      if (card.id !== targetCard?.id) {
        const candidateIndex = decoys.findIndex((word) => cardTextFitsSpawn(state, card, word));
        if (candidateIndex >= 0) card.word = decoys.splice(candidateIndex, 1)[0];
      } else {
        card.location = { kind: "ground", position: card.spawn, availableAt: state.elapsedMs };
      }
      card.refreshAt += card.id * 1150;
    }
    return;
  }

  for (const card of state.cards) {
    const location = card.location;
    if (location.kind === "respawning" && location.readyAt <= state.elapsedMs) {
      if (card.targetSlot !== undefined) {
        const nextWord = state.players.find((player) => player.slot === card.targetSlot)!.target!;
        card.word = nextWord;
      } else {
        if (card.word === state.target && state.nextRoundAt !== null) continue;
        renewDecoy(state, card);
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
        card.refreshAt = state.elapsedMs + CARD_REFRESH_MS;
      }
    }
  }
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
  let refreshPersonalTarget = false;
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
        if (state.settings.mode === "word") {
          rememberTargetRegions(state, player);
          refreshPersonalTarget = true;
        }
        player.target = state.settings.mode === "attention" ? nextAttentionTarget(state, player) : nextTarget(state);
        state.cards.forEach((card) => {
          if (card.targetSlot === player.slot && card.location.kind === "ground" && state.settings.mode !== "word") card.word = player.target!;
          if (card.decoySlot === player.slot) card.refreshAt = state.elapsedMs;
        });
      } else {
        taskCompleted = true;
        state.nextRoundAt = state.elapsedMs + ROUND_PAUSE_MS;
      }
      if (taskCompleted) player.completedTasks = (player.completedTasks ?? 0) + 1;
    } else player.wrong++;
    carried.location = { kind: "respawning", readyAt: state.elapsedMs + RESPAWN_MS };
    player.carryId = null;
    if (correct && refreshPersonalTarget) placePlayerTargetCards(state, player);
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
