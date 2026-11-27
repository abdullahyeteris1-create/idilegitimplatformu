import Phaser from "phaser";
import { BASES, BUILDINGS, PLANTERS, ROAD, WORLD } from "@/lib/zihin-arenasi/neon-city";
import type { ArenaPlayer, ArenaVehicle } from "@/lib/zihin-arenasi/simulation";

type Graphics = Phaser.GameObjects.Graphics;
const INK = 0x10172f;
const GLASS = 0xc9f9ff;
const DISTRICTS = ["ATÖLYE", "GÖZLEMEVİ", "ARŞİV", "İSTASYON", "PARK", "STÜDYO", "LAB", "ÇARŞI"];

function box(g: Graphics, x: number, y: number, width: number, height: number, radius: number, color: number, alpha = 1) {
  g.fillStyle(color, alpha).fillRoundedRect(x, y, width, height, radius);
}

function line(g: Graphics, x: number, y: number, toX: number, toY: number, color: number, width = 2, alpha = 1) {
  g.lineStyle(width, color, alpha).lineBetween(x, y, toX, toY);
}

function disk(g: Graphics, x: number, y: number, radius: number, color: number, alpha = 1) {
  g.fillStyle(color, alpha).fillCircle(x, y, radius);
}

function polygon(g: Graphics, x: number, y: number, points: number[][], color: number, scale = 1) {
  g.fillStyle(color).fillPoints(points.map(([px, py]) => new Phaser.Geom.Point(x + px * scale, y + py * scale)), true);
}

function baseSymbol(g: Graphics, x: number, y: number, symbol: typeof BASES[number]["symbol"], color: number, scale = 1) {
  if (symbol === "moon") {
    disk(g, x, y, 11 * scale, color);
    disk(g, x + 5 * scale, y - 4 * scale, 9 * scale, 0x26334f);
    return;
  }
  const shapes = {
    diamond: [[0,-12],[11,0],[0,12],[-11,0]],
    star: [[0,-13],[4,-4],[13,-4],[6,2],[9,11],[0,6],[-9,11],[-6,2],[-13,-4],[-4,-4]],
    triangle: [[0,-12],[12,9],[-12,9]],
    hexagon: [[-6,-10],[6,-10],[12,0],[6,10],[-6,10],[-12,0]],
    bolt: [[-1,-13],[-10,2],[-2,2],[-4,13],[11,-4],[3,-4],[6,-13]],
  };
  polygon(g, x, y, shapes[symbol], color, scale);
}

export function paintCity(scene: Phaser.Scene) {
  const g = scene.add.graphics().setDepth(-100);
  const width = WORLD.width;
  const height = WORLD.height;
  g.fillStyle(0x18223e).fillRect(0, 0, width, height);
  box(g, 13, 13, width - 26, height - 26, 32, 0x202f50);
  box(g, 23, 23, width - 46, height - 46, 26, 0x253957);
  g.lineStyle(2, 0x6e9bdd, 0.24).strokeRoundedRect(24, 24, width - 48, height - 48, 26);
  for (let x = 32; x < width - 20; x += 28) {
    line(g, x, 32, x, height - 32, 0x88abdf, 1, 0.08);
    for (let y = 36; y < height - 24; y += 28) disk(g, x, y, 1.25, 0xa6bce4, 0.14);
  }
  for (let y = 32; y < height - 20; y += 28) line(g, 32, y, width - 32, y, 0x88abdf, 1, 0.08);
  for (const y of [62, 414]) {
    for (const x of [50, 330, 625, 901]) {
      box(g, x, y, 169, 205, 24, 0x1a2e49, 0.7);
      g.lineStyle(1, 0x7189bd, 0.19).strokeRoundedRect(x, y, 169, 205, 24);
    }
  }
  for (const x of [280, 560, 840]) {
    box(g, x - 24, 34, 48, 612, 16, 0x546686, 0.30);
    line(g, x, 38, x, 642, 0x8ba6ce, 1, 0.23);
  }
  for (const y of [49, 630]) {
    for (const x of [64, 224, 324, 471, 648, 799, 900, 1025]) {
      box(g, x, y, 30, 3, 2, 0x7cbef1, 0.4);
      box(g, x + 4, y + 9, 15, 2, 1, 0xb8e5fe, 0.18);
    }
  }

  const roadHeight = ROAD.bottom - ROAD.top;
  g.fillStyle(0x141a33).fillRect(0, ROAD.top - 16, width, roadHeight + 32);
  g.fillStyle(0x6780a6).fillRect(0, ROAD.top - 12, width, roadHeight + 24);
  g.fillStyle(0x383f61).fillRect(0, ROAD.top - 8, width, roadHeight + 16);
  g.fillStyle(0x1d2440).fillRect(0, ROAD.top, width, roadHeight);
  g.fillStyle(0x2a3452).fillRect(0, ROAD.top + 2, width, roadHeight - 4);
  for (let x = 5; x < width; x += 13) {
    line(g, x, ROAD.top - 12, x + 7, ROAD.top - 5, 0xc0d5ec, 1, 0.22);
    line(g, x, ROAD.bottom + 5, x + 7, ROAD.bottom + 12, 0xc0d5ec, 1, 0.22);
  }
  for (let x = 10; x < width; x += 51) {
    box(g, x, ROAD.center - 2, 27, 4, 2, 0xffd38a, 0.52);
    for (const y of [ROAD.top - 9, ROAD.bottom + 9]) line(g, x, y - 4, x, y + 4, 0x9fb8de, 1, 0.4);
  }
  for (const x of [280, 560, 840]) {
    for (let offset = 6; offset < roadHeight - 6; offset += 13) {
      box(g, x - 19, ROAD.top + offset, 38, 6, 2, 0xc4d5ed, 0.69);
    }
  }
  for (const x of [178, 419, 700, 942]) {
    polygon(g, x, 318, [[-11,-3],[1,-3],[1,-8],[13,0],[1,8],[1,3],[-11,3]], 0x485872);
    polygon(g, x, 362, [[11,-3],[-1,-3],[-1,-8],[-13,0],[-1,8],[-1,3],[11,3]], 0x485872);
  }
  for (const x of [47, 323, 503, 625, 802, 1069]) {
    for (const y of [ROAD.top - 26, ROAD.bottom + 26]) {
      disk(g, x, y, 15, 0x8addff, 0.045);
      disk(g, x, y, 9, 0x8addff, 0.13);
      box(g, x - 3, y - 4, 6, 12, 2, 0x111a30);
      disk(g, x, y - 4, 4, 0xbdefff, 0.9);
    }
  }
  for (const base of BASES) {
    const { x, y, color, symbol } = base;
    disk(g, x + 4, y + 8, 44, INK, 0.75);
    disk(g, x, y, 51, color, 0.07);
    disk(g, x, y, 45, 0x182641);
    disk(g, x, y, 41, color, 0.24);
    g.lineStyle(2, color, 0.65).strokeCircle(x, y, 42);
    for (let angle = Math.PI / 4; angle < Math.PI * 2; angle += Math.PI / 4) {
      const bevel = angle + 0.12;
      line(g, x + Math.cos(angle) * 31, y + Math.sin(angle) * 31,
        x + Math.cos(bevel) * 40, y + Math.sin(bevel) * 40, color, 3, 0.42);
    }
    g.lineStyle(1, color, 0.32).strokeCircle(x, y, 35);
    disk(g, x, y, 23, 0x26334f);
    g.lineStyle(2, color, 0.75).strokeCircle(x, y, 23);
    baseSymbol(g, x, y, symbol, color, 1.15);
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 2) {
      disk(g, x + Math.cos(angle) * 42, y + Math.sin(angle) * 42, 3, color);
    }
  }
  g.generateTexture("neon-city-ground", width, height);
  g.destroy();
  scene.add.image(0, 0, "neon-city-ground").setOrigin(0).setDepth(-100);

  BUILDINGS.forEach(({ x, y, width, height, color, trim }, index) => {
    const roof = scene.add.graphics().setDepth(y + height);
    box(roof, x + 10, y + 12, width + 4, height + 5, 12, INK, 0.62);
    box(roof, x, y, width, height, 10, 0x162542);
    for (let window = x + 13; window < x + width - 12; window += 17) {
      box(roof, window, y + height - 13, 9, 7, 2, trim, 0.68);
    }
    box(roof, x, y - 19, width, height, 10, color);
    box(roof, x + 7, y - 12, width - 14, height - 14, 7, INK, 0.24);
    roof.lineStyle(2, trim, 0.72).strokeRoundedRect(x + 3, y - 16, width - 6, height - 6, 8);
    line(roof, x + 11, y - 12, x + width - 12, y - 12, 0xe1f5ff, 2, 0.23);
    box(roof, x + 17, y - 4, 38, 19, 4, 0x172640);
    for (let grille = 0; grille < 3; grille++) line(roof, x + 23, y + grille * 4, x + 49, y + grille * 4, trim, 1, 0.52);
    box(roof, x + width - 35, y + 5, 18, 17, 4, trim, 0.82);
    box(roof, x + width - 31, y + 8, 10, 11, 2, color);
    box(roof, x + 13, y + height - 43, 87, 17, 4, INK, 0.9);
    const sign = scene.add.text(x + 19, y + height - 41, DISTRICTS[index], {
      fontFamily: "Segoe UI, sans-serif", fontSize: "10px", fontStyle: "bold",
      color: `#${trim.toString(16)}`, resolution: 2,
    });
    sign.setDepth(y + height + 0.1);
  });
  PLANTERS.forEach((planter, index) => {
    const tree = scene.add.graphics().setDepth(planter.y + planter.height);
    const x = planter.x + 12;
    const y = planter.y + 12;
    disk(tree, x + 5, y + 6, 19, INK, 0.44);
    box(tree, x - 12, y - 8, 24, 21, 6, 0x395371);
    const pink = index % 3 === 1;
    disk(tree, x, y - 6, 17, pink ? 0x904876 : 0x247974);
    disk(tree, x - 6, y - 12, 11, pink ? 0xbd6094 : 0x3fa897);
    disk(tree, x + 5, y - 15, 8, pink ? 0xf48cb5 : 0x6fd6ad);
    disk(tree, x - 9, y - 14, 3, pink ? 0xffc0e0 : 0x93e8b8, 0.72);
  });
}

export function paintVehicle(g: Graphics, car: ArenaVehicle) {
  g.clear().setPosition(car.position.x, car.position.y).setDepth(car.position.y);
  const dir = car.direction;
  g.fillStyle(INK, 0.48).fillEllipse(4, 7, 82, 35);
  polygon(g, 0, 0, [[dir*29,-11],[dir*60,-17],[dir*60,17],[dir*29,11]], 0x63759e);
  for (const x of [-24, 23]) {
    box(g, x - 5, -17, 12, 7, 3, INK);
    box(g, x - 5, 10, 12, 7, 3, INK);
  }
  box(g, -37, -14, 74, 28, 9, car.color);
  box(g, -17, -11, 34, 22, 6, 0x263852);
  box(g, -10, -8, 19, 16, 4, car.color, 0.86);
  line(g, -5, -6, 5, -6, 0xf8fbff, 2, 0.57);
  for (const y of [-8, 5]) {
    box(g, dir * 32 - 2, y, 5, 4, 1, 0xfff2c4);
    box(g, -dir * 32 - 2, y, 5, 4, 1, 0x9c3557);
  }
}

export function paintPlayer(g: Graphics, shadow: Graphics, player: ArenaPlayer, elapsedMs: number, stride: number, reduceMotion: boolean) {
  const { x, y } = player.position;
  const tint = BASES[player.slot].color;
  const carrying = player.carryId !== null;
  const strideOffset = player.moving && !reduceMotion ? Math.sin(stride) : 0;
  const bob = -Math.abs(strideOffset) * 3;
  const remaining = Math.max(0, player.recoverUntil - elapsedMs);
  const squash = reduceMotion || !remaining ? 0 : Math.max(0, (remaining - 650) / 250);
  const turn = (player.facing.x * strideOffset * 0.055) + (remaining && !reduceMotion ? Math.sin(remaining / 42) * 0.15 * squash : 0);
  g.clear().setPosition(x, y).setDepth(y + 1).setScale(1 + squash * 0.26, 1 - squash * 0.31).setRotation(turn);
  shadow.clear().setPosition(x, y).setDepth(y + 0.5);
  shadow.fillStyle(INK, 0.64).fillEllipse(3, 8, 42, 17);
  shadow.lineStyle(2, remaining ? 0xffaa74 : tint, 0.75).strokeEllipse(0, 7, 41, 17);
  const outline = 0x101b30;
  for (const side of [-1, 1]) {
    const footY = 3 + side * strideOffset * 6;
    box(g, side * 8 - 5, footY, 11, 13, 4, outline);
    box(g, side * 8 - 3, footY + 1, 8, 8, 3, 0x597b99);
    line(g, side * 8 - 1, footY + 7, side * 8 + 3, footY + 7, GLASS, 1, 0.7);
  }
  box(g, -16, -21 + bob, 32, 30, 11, outline);
  box(g, -13, -19 + bob, 26, 25, 9, tint);
  box(g, -9, -11 + bob, 18, 13, 5, 0x25435d);
  box(g, -6, -8 + bob, 12, 4, 2, carrying ? 0xffd66c : GLASS);
  for (const side of [-1, 1]) {
    const armY = bob + (carrying ? -16 : -8 + side * strideOffset * 4);
    box(g, side * 15 - 5, armY, 10, 13, 4, outline);
    box(g, side * 15 - 3, armY + 1, 6, 9, 3, carrying ? 0xffe4a1 : tint);
  }
  const face = player.facing.x * 5;
  const visorY = -27 + bob + player.facing.y * 2;
  box(g, -19, -36 + bob, 38, 27, 11, outline);
  box(g, -16, -34 + bob, 32, 22, 9, remaining > 790 ? 0xffe3c6 : tint);
  box(g, -12 + face, visorY - 3, 24, 13, 5, 0x152e46);
  line(g, -9 + face, visorY - 1, 8 + face, visorY - 1, 0x91dcf2, 1, 0.35);
  if (player.facing.y > -0.85) {
    for (const eye of [-5, 5]) box(g, face + eye - 1, visorY + 2, 3, 4, 1, remaining ? 0xffd299 : GLASS);
  } else {
    box(g, -5, visorY + 2, 10, 4, 2, 0x5fa3bd);
  }
  line(g, -10, -32 + bob, 8, -32 + bob, 0xf4ffff, 2, 0.66);
  if (remaining) {
    for (let star = 0; star < 3; star++) {
      const angle = star * Math.PI * 2 / 3 + (reduceMotion ? 0 : remaining / 140);
      polygon(g, Math.cos(angle) * 25, -39 + Math.sin(angle) * 5, [[0,-5],[1,-1],[5,0],[1,1],[0,5],[-1,1],[-5,0],[-1,-1]], 0xffd981);
    }
  }
}

export function paintCard(plate: Graphics, width: number, carried: boolean) {
  plate.clear();
  box(plate, -width / 2 + 2, -15, width, 36, 9, INK, 0.76);
  box(plate, -width / 2, -18, width, 36, 9, carried ? 0xffd375 : 0xe6f2ff);
  box(plate, -width / 2 + 3, -15, width - 6, 29, 7, carried ? 0xffedbb : 0xf8fbff);
  disk(plate, -width / 2 + 12, 0, 3, carried ? 0xa36524 : 0x31668e);
  if (carried) polygon(plate, 0, 17, [[-6,0],[6,0],[0,7]], 0xffd375);
}

export function paintFeedback(g: Graphics, kind: "pickup" | "drop" | "hit" | "correct" | "wrong", progress: number, reduced: boolean) {
  const colors = { pickup: 0x83e9ff, drop: 0xffb371, hit: 0xffb371, correct: 0x86f3b9, wrong: 0xff91a5 };
  const radius = reduced ? 30 : 17 + progress * (kind === "correct" ? 64 : 43);
  const opacity = 1 - progress;
  const color = colors[kind];
  g.clear().lineStyle(3, color, opacity * 0.9).strokeCircle(0, 0, radius);
  g.lineStyle(1, color, opacity * 0.6).strokeCircle(0, 0, radius + 6);
  if (reduced) return;
  for (let index = 0; index < 8; index++) {
    const angle = index * Math.PI / 4 + progress * 0.28;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    disk(g, x, y, 3 * opacity + 1, color, opacity);
  }
}
