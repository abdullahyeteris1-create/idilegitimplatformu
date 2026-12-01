import { BASES, SOLIDS, WORLD, type Point, type Rect } from "./neon-city";

const CARD_HEIGHT = 38;
const CLEARANCE = 10;
// Covers common phone landscape viewports (camera zoom >= 0.72) while keeping
// placement deterministic on both the browser and the authoritative server.
const MIN_SUPPORTED_ZOOM = 0.72;
const GRID_STEP = 16;
const candidateCache = new Map<string, readonly Point[]>();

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
  if (BASES.some((base) => Math.hypot(base.x - point.x, base.y - point.y) < 50)) return false;
  if (SOLIDS.some((solid) => overlaps(card, { x: solid.x + solid.width / 2, y: solid.y + solid.height / 2,
    width: solid.width, height: solid.height }, CLEARANCE))) return false;
  return occupied.every(({ point: otherPoint, footprint: otherFootprint }) =>
    !overlaps(card, occupiedRect(otherPoint, otherFootprint), CLEARANCE));
}

type Placement = { id: number; text: string; preferred: Point; priority?: number; maxDistance?: number; limitPoint?: Point; rankPoint?: Point };

function candidatePoints(preferred: Point): readonly Point[] {
  const key = `${preferred.x},${preferred.y}`;
  const cached = candidateCache.get(key);
  if (cached) return cached;
  const points: Point[] = [];
  for (let y = 32; y <= WORLD.height - 32; y += GRID_STEP) {
    for (let x = 48; x <= WORLD.width - 48; x += GRID_STEP) points.push({ x, y });
  }
  points.sort((a, b) => (a.x - preferred.x) ** 2 + (a.y - preferred.y) ** 2
    - ((b.x - preferred.x) ** 2 + (b.y - preferred.y) ** 2) || a.y - b.y || a.x - b.x);
  candidateCache.set(key, points);
  if (candidateCache.size > 128) candidateCache.delete(candidateCache.keys().next().value!);
  return points;
}

/** Places wider cards first and keeps each as close as possible to its original anchor. */
export function placeArenaCards<T extends Placement>(cards: readonly T[], fixed: readonly { point: Point; footprint: Rect }[] = []): Map<number, Point> {
  const placed: { point: Point; footprint: Rect }[] = [...fixed];
  const positions = new Map<number, Point>();
  const ordered = [...cards].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0)
    || arenaCardFootprint(b.text).width - arenaCardFootprint(a.text).width || a.id - b.id);
  for (const card of ordered) {
    const footprint = arenaCardFootprint(card.text);
    const point = candidatePoints(card.rankPoint ?? card.preferred).find((candidate) => (!card.maxDistance || !card.limitPoint
      || (candidate.x - card.limitPoint.x) ** 2 + (candidate.y - card.limitPoint.y) ** 2 <= card.maxDistance ** 2)
      && isArenaCardPositionClear(candidate, footprint, placed));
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
  return candidatePoints(preferred).find((candidate) => allowed(candidate) && isArenaCardPositionClear(candidate, footprint, occupied));
}
