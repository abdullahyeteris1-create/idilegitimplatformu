export type Point = { x: number; y: number };
export type Rect = Point & { width: number; height: number };

export const WORLD = { width: 1120, height: 680 };
export const PLAYER_RADIUS = 14;
export const BASE_RADIUS = 39;

export const BASES = [
  { x: 132, y: 110, color: 0xff647e, symbol: "diamond", name: "Kırmızı" },
  { x: 560, y: 592, color: 0x57d7ff, symbol: "star", name: "Mavi" },
  { x: 988, y: 110, color: 0x7dedac, symbol: "triangle", name: "Yeşil" },
  { x: 132, y: 592, color: 0xffd878, symbol: "hexagon", name: "Sarı" },
  { x: 560, y: 110, color: 0xbc91ff, symbol: "moon", name: "Mor" },
  { x: 988, y: 592, color: 0xffa36d, symbol: "bolt", name: "Turuncu" },
] as const;

export type BaseSlot = 0 | 1 | 2 | 3 | 4 | 5;

// The render layer can replace its artwork without changing these footprints.
export const BUILDINGS = [
  { x: 91, y: 201, width: 144, height: 59, color: 0x384d85, trim: 0x77b7ff },
  { x: 347, y: 103, width: 127, height: 69, color: 0x67457f, trim: 0xffa1d2 },
  { x: 642, y: 102, width: 131, height: 70, color: 0x315e78, trim: 0x62e9e1 },
  { x: 886, y: 201, width: 146, height: 59, color: 0x384775, trim: 0xa1aaff },
  { x: 91, y: 436, width: 144, height: 60, color: 0x3a5474, trim: 0x87e3d3 },
  { x: 347, y: 503, width: 127, height: 70, color: 0x5a477c, trim: 0xc7a4ff },
  { x: 642, y: 503, width: 131, height: 70, color: 0x385975, trim: 0x79d5ff },
  { x: 886, y: 436, width: 146, height: 60, color: 0x664b73, trim: 0xffb09f },
] as const;

export const PLANTERS: readonly Rect[] = [
  { x: 58, y: 128, width: 24, height: 24 },
  { x: 1037, y: 128, width: 24, height: 24 },
  { x: 58, y: 537, width: 24, height: 24 },
  { x: 1037, y: 537, width: 24, height: 24 },
  { x: 370, y: 237, width: 24, height: 24 },
  { x: 726, y: 237, width: 24, height: 24 },
  { x: 370, y: 429, width: 24, height: 24 },
  { x: 726, y: 429, width: 24, height: 24 },
];
export const SOLIDS = [...BUILDINGS, ...PLANTERS];

export const ROAD = { top: 294, bottom: 386, center: 340 };

export const CARD_SPAWNS: readonly Point[] = [
  { x: 274, y: 187 }, { x: 487, y: 229 }, { x: 632, y: 229 }, { x: 845, y: 187 },
  { x: 274, y: 507 }, { x: 487, y: 463 }, { x: 632, y: 463 }, { x: 845, y: 507 },
];

/** Sixteen safe city regions, spaced between buildings and away from the moving lanes. */
export const CARD_REGION_ANCHORS: readonly Point[] = [
  { x: 330, y: 210 }, { x: 510, y: 210 }, { x: 690, y: 210 }, { x: 870, y: 210 },
  { x: 330, y: 260 }, { x: 510, y: 260 }, { x: 690, y: 260 }, { x: 870, y: 260 },
  { x: 330, y: 420 }, { x: 510, y: 420 }, { x: 690, y: 420 }, { x: 870, y: 420 },
  { x: 330, y: 470 }, { x: 510, y: 470 }, { x: 690, y: 470 }, { x: 870, y: 470 },
];

export const TRAFFIC = [
  { y: 318, start: 100, speed: 134, direction: 1, color: 0xff7d75 },
  { y: 318, start: 675, speed: 134, direction: 1, color: 0xcc90ff },
  { y: 362, start: 415, speed: 151, direction: -1, color: 0x5ae4da },
  { y: 362, start: 999, speed: 151, direction: -1, color: 0xffcc66 },
] as const;

const EASY_EXTRA_TRAFFIC = { y: 318, start: 1003, speed: 134, direction: 1, color: 0xff9ba5 } as const;
const MEDIUM_EXTRA_TRAFFIC = { y: 362, start: 92, speed: 151, direction: -1, color: 0x82cfff } as const;

/** Integer totals nearest the requested density increase from the four-car map baseline. */
export const TRAFFIC_COUNTS = { easy: 5, medium: 5, hard: 6 } as const;
export type TrafficDifficulty = keyof typeof TRAFFIC_COUNTS;
export type TrafficRoute = typeof TRAFFIC[number] | typeof EASY_EXTRA_TRAFFIC | typeof MEDIUM_EXTRA_TRAFFIC;

/** Extra lane assignment alternates per match so five-car rounds do not favor one road. */
export function trafficForDifficulty(difficulty: TrafficDifficulty, roadVariant = 0): readonly TrafficRoute[] {
  const extra = roadVariant % 2 === 0 ? EASY_EXTRA_TRAFFIC : MEDIUM_EXTRA_TRAFFIC;
  return difficulty === "hard"
    ? [...TRAFFIC, EASY_EXTRA_TRAFFIC, MEDIUM_EXTRA_TRAFFIC]
    : [...TRAFFIC, extra];
}

export const VEHICLE_SIZE = { width: 73, height: 32 };
