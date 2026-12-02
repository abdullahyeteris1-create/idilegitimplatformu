import { BASE_RADIUS, BASES, CARD_REGION_ANCHORS, PLAYER_RADIUS, SOLIDS, TRAFFIC, VEHICLE_SIZE, WORLD, type Point, type Rect } from "./neon-city";

const CARD_HEIGHT = 38;
const CLEARANCE = 10;
export const BASE_CARD_CLEARANCE = 56;
const TRAFFIC_CARD_PREFERENCE_CLEARANCE = PLAYER_RADIUS + VEHICLE_SIZE.height / 2 + 12;
// Covers common phone landscape viewports (camera zoom >= 0.72) while keeping
// placement deterministic on both the browser and the authoritative server.
const MIN_SUPPORTED_ZOOM = 0.72;
const GRID_STEP = 16;
const candidateCache = new Map<string, readonly Point[]>();
const regionCandidateCache = new Map<string, readonly Point[]>();
const walkMapCache = new Map<string, { columns: number; rows: number; distances: Int16Array }>();

function textWidthAtBaseFont(text: string) {
  return [...text].reduce((width, character) => {
    if ("İŞĞM".includes(character)) return width + 11;
    if (/\d/.test(character)) return width + 10;
    return width + 9;
  }, 0);
}

export function arenaCardFootprint(text: string): Rect {
  const width = Math.ceil((textWidthAtBaseFont(text) + 48) / MIN_SUPPORTED_ZOOM);
  return { x: 0, y: 0, width: Math.max(104, width), height: CARD_HEIGHT };
}

export function cardPlacementRegion(point: Point): number {
  let bestRegion = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  CARD_REGION_ANCHORS.forEach((anchor, region) => {
    const distance = (anchor.x - point.x) ** 2 + (anchor.y - point.y) ** 2;
    if (distance < bestDistance) { bestDistance = distance; bestRegion = region; }
  });
  return bestRegion;
}

function walkable(point: Point) {
  return SOLIDS.every((solid) => {
    const x = Math.max(solid.x, Math.min(point.x, solid.x + solid.width));
    const y = Math.max(solid.y, Math.min(point.y, solid.y + solid.height));
    return (point.x - x) ** 2 + (point.y - y) ** 2 >= PLAYER_RADIUS ** 2;
  });
}

function walkDistanceMap(base: Point) {
  const key = `${base.x},${base.y}`;
  const cached = walkMapCache.get(key);
  if (cached) return cached;
  const columns = Math.floor((WORLD.width - PLAYER_RADIUS * 2) / GRID_STEP) + 1;
  const rows = Math.floor((WORLD.height - PLAYER_RADIUS * 2) / GRID_STEP) + 1;
  const pointAt = (index: number) => ({ x: PLAYER_RADIUS + (index % columns) * GRID_STEP,
    y: PLAYER_RADIUS + Math.floor(index / columns) * GRID_STEP });
  const col = Math.round((base.x - PLAYER_RADIUS) / GRID_STEP);
  const row = Math.round((base.y - PLAYER_RADIUS) / GRID_STEP);
  const start = row * columns + col;
  const distances = new Int16Array(columns * rows).fill(-1);
  distances[start] = 0;
  const queue = [start];
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    const x = current % columns;
    const neighbors = [x > 0 ? current - 1 : -1, x < columns - 1 ? current + 1 : -1,
      current - columns, current + columns];
    for (const next of neighbors) {
      if (next < 0 || next >= distances.length || distances[next] !== -1 || !walkable(pointAt(next))) continue;
      distances[next] = distances[current] + 1;
      queue.push(next);
    }
  }
  const result = { columns, rows, distances };
  walkMapCache.set(key, result);
  return result;
}

/** Shortest walk distance on the same obstacle-aware grid used by placement tests. */
export function arenaWalkDistance(from: Point, to: Point, pickupRadius = 26): number | undefined {
  const { columns, rows, distances } = walkDistanceMap(from);
  const col = Math.round((to.x - PLAYER_RADIUS) / GRID_STEP);
  const row = Math.round((to.y - PLAYER_RADIUS) / GRID_STEP);
  let shortest = Number.POSITIVE_INFINITY;
  for (let y = row - 2; y <= row + 2; y++) for (let x = col - 2; x <= col + 2; x++) {
    if (x < 0 || y < 0 || x >= columns || y >= rows) continue;
    const point = { x: PLAYER_RADIUS + x * GRID_STEP, y: PLAYER_RADIUS + y * GRID_STEP };
    const approach = Math.hypot(point.x - to.x, point.y - to.y);
    const distance = distances[y * columns + x];
    if (approach <= pickupRadius && distance >= 0) shortest = Math.min(shortest, distance * GRID_STEP + approach);
  }
  return Number.isFinite(shortest) ? shortest : undefined;
}

/** Full objective route: walk to the card, then return to the player's own base. */
export function arenaRoundTripDistance(from: Point, to: Point, pickupRadius = 26): number | undefined {
  const outbound = arenaWalkDistance(from, to, pickupRadius);
  const returnTrip = arenaWalkDistance(to, from, pickupRadius);
  return outbound === undefined || returnTrip === undefined ? undefined : outbound + returnTrip;
}

function overlaps(first: Rect, second: Rect, clearance = 0) {
  return first.x - first.width / 2 < second.x + second.width / 2 + clearance
    && first.x + first.width / 2 > second.x - second.width / 2 - clearance
    && first.y - first.height / 2 < second.y + second.height / 2 + clearance
    && first.y + first.height / 2 > second.y - second.height / 2 - clearance;
}

function occupiedRect(point: Point, footprint: Rect): Rect {
  return { x: point.x, y: point.y, width: footprint.width, height: footprint.height };
}

export function isArenaCardPositionClear(
  point: Point,
  footprint: Rect,
  occupied: readonly { point: Point; footprint: Rect }[] = [],
) {
  const card = occupiedRect(point, footprint);
  if (card.x - card.width / 2 < CLEARANCE || card.x + card.width / 2 > WORLD.width - CLEARANCE
    || card.y - card.height / 2 < CLEARANCE || card.y + card.height / 2 > WORLD.height - CLEARANCE) return false;
  const baseClearance = BASE_RADIUS + BASE_CARD_CLEARANCE;
  if (BASES.some((base) => {
    const dx = Math.max(Math.abs(base.x - card.x) - card.width / 2, 0);
    const dy = Math.max(Math.abs(base.y - card.y) - card.height / 2, 0);
    return dx * dx + dy * dy < baseClearance ** 2;
  })) return false;
  if (SOLIDS.some((solid) => overlaps(card, { x: solid.x + solid.width / 2, y: solid.y + solid.height / 2,
    width: solid.width, height: solid.height }, CLEARANCE))) return false;
  return occupied.every(({ point: otherPoint, footprint: otherFootprint }) =>
    !overlaps(card, occupiedRect(otherPoint, otherFootprint), CLEARANCE));
}

type Placement = {
  id: number; text: string; preferred: Point; priority?: number; maxDistance?: number;
  minDistance?: number; minPathDistance?: number; maxPathDistance?: number;
  limitPoint?: Point; rankPoint?: Point; avoidRegions?: readonly number[];
  preferredRegion?: number; idealRoundTripDistance?: number;
};

function candidatePoints(preferred: Point, footprint: Rect): readonly Point[] {
  const key = `${preferred.x},${preferred.y},${footprint.width},${footprint.height}`;
  const cached = candidateCache.get(key);
  if (cached) return cached;
  const points: Point[] = [];
  for (let y = 32; y <= WORLD.height - 32; y += GRID_STEP) {
    for (let x = 48; x <= WORLD.width - 48; x += GRID_STEP) {
      const point = { x, y };
      if (isArenaCardPositionClear(point, footprint)) points.push(point);
    }
  }
  const score = (point: Point) => (point.x - preferred.x) ** 2 + (point.y - preferred.y) ** 2
    + (TRAFFIC.some((lane) => Math.abs(lane.y - point.y) < TRAFFIC_CARD_PREFERENCE_CLEARANCE) ? WORLD.width * WORLD.height * 10 : 0);
  points.sort((a, b) => score(a) - score(b) || a.y - b.y || a.x - b.x);
  candidateCache.set(key, points);
  if (candidateCache.size > 128) candidateCache.delete(candidateCache.keys().next().value!);
  return points;
}

function candidatePointsInRegion(region: number, footprint: Rect): readonly Point[] {
  const key = `${region},${footprint.width},${footprint.height}`;
  const cached = regionCandidateCache.get(key);
  if (cached) return cached;
  const points = candidatePoints(CARD_REGION_ANCHORS[region], footprint)
    .filter((point) => cardPlacementRegion(point) === region);
  regionCandidateCache.set(key, points);
  if (regionCandidateCache.size > 256) regionCandidateCache.delete(regionCandidateCache.keys().next().value!);
  return points;
}

/** Places wider cards first while balancing route length and retaining their assigned city region. */
export function placeArenaCards<T extends Placement>(cards: readonly T[], fixed: readonly { point: Point; footprint: Rect }[] = []): Map<number, Point> {
  const placed: { point: Point; footprint: Rect }[] = [...fixed];
  const positions = new Map<number, Point>();
  const ordered = [...cards].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0)
    || arenaCardFootprint(b.text).width - arenaCardFootprint(a.text).width || a.id - b.id);
  for (const card of ordered) {
    const footprint = arenaCardFootprint(card.text);
    const find = (allowRecentRegion: boolean, allowLongTargetTrip: boolean, allowOtherRegions: boolean) => {
      const source = !allowOtherRegions && card.preferredRegion !== undefined
        ? candidatePointsInRegion(card.preferredRegion, footprint)
        : candidatePoints(card.rankPoint ?? card.preferred, footprint);
      const candidates = source.filter((candidate) => {
      if (!allowRecentRegion && card.avoidRegions?.includes(cardPlacementRegion(candidate))) return false;
      if (!allowOtherRegions && card.preferredRegion !== undefined
        && cardPlacementRegion(candidate) !== card.preferredRegion) return false;
      if (card.limitPoint) {
        const distanceSquared = (candidate.x - card.limitPoint.x) ** 2 + (candidate.y - card.limitPoint.y) ** 2;
        if (card.maxDistance !== undefined && distanceSquared > card.maxDistance ** 2) return false;
        if (card.minDistance !== undefined && distanceSquared < card.minDistance ** 2) return false;
        if (card.minPathDistance !== undefined || card.maxPathDistance !== undefined) {
          const pathDistance = arenaWalkDistance(card.limitPoint, candidate);
          if (pathDistance === undefined) return false;
          if (card.minPathDistance !== undefined && pathDistance < card.minPathDistance) return false;
          if (!allowLongTargetTrip && card.maxPathDistance !== undefined && pathDistance > card.maxPathDistance) return false;
        }
      }
      return isArenaCardPositionClear(candidate, footprint, placed);
      });
      if (card.idealRoundTripDistance === undefined || !card.limitPoint) return candidates[0];
      let best: Point | undefined;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const candidate of candidates) {
        const outbound = arenaWalkDistance(card.limitPoint!, candidate);
        const anchorDrift = Math.hypot(candidate.x - card.preferred.x, candidate.y - card.preferred.y);
        // The walk grid is undirected; twice the outbound path is a fast symmetric round-trip estimate.
        if (outbound === undefined) continue;
        const score = Math.abs(outbound * 2 - card.idealRoundTripDistance!) * 4 + anchorDrift * 0.25;
        if (score < bestScore) { best = candidate; bestScore = score; }
      }
      return best;
    };
    // If a band is full, expand the trip distance or reconsider an older region.
    // Every fallback still uses the same base, obstacle, boundary and overlap checks.
    const point = find(false, false, false) ?? find(false, false, true)
      ?? find(false, true, false) ?? find(false, true, true)
      ?? find(true, false, false) ?? find(true, false, true)
      ?? find(true, true, false) ?? find(true, true, true);
    if (!point) throw new Error(`Arena kartı için güvenli konum bulunamadı (kart ${card.id}, ${card.text}).`);
    positions.set(card.id, point);
    placed.push({ point, footprint });
  }
  return positions;
}

export function findArenaCardPosition(
  preferred: Point,
  text: string,
  occupied: readonly { point: Point; footprint: Rect }[] = [],
  allowed: (point: Point) => boolean = () => true,
): Point | undefined {
  const footprint = arenaCardFootprint(text);
  return candidatePoints(preferred, footprint).find((candidate) => allowed(candidate) && isArenaCardPositionClear(candidate, footprint, occupied));
}
