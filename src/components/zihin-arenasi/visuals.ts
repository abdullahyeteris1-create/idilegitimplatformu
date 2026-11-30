import * as Phaser from "phaser";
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
  g.fillStyle(0x18213d).fillRect(0, 0, width, height);
  box(g, 13, 13, width - 26, height - 26, 32, 0x31415f);
  box(g, 23, 23, width - 46, height - 46, 26, 0x4b5b73);
  box(g, 29, 29, width - 58, height - 58, 22, 0x34455f);
  g.lineStyle(2, 0x9eb9dc, 0.34).strokeRoundedRect(24, 24, width - 48, height - 48, 26);
  for (let x = 32; x < width - 20; x += 28) {
    line(g, x, 32, x, height - 32, 0x88abdf, 1, 0.08);
    for (let y = 36; y < height - 24; y += 28) disk(g, x, y, 1.25, 0xa6bce4, 0.14);
  }
  for (let y = 32; y < height - 20; y += 28) line(g, 32, y, width - 32, y, 0x88abdf, 1, 0.08);
  for (const y of [62, 414]) {
    for (const x of [50, 330, 625, 901]) {
      box(g, x, y, 169, 205, 24, 0x263852, 0.86);
      g.lineStyle(1, 0xb6c9df, 0.17).strokeRoundedRect(x, y, 169, 205, 24);
    }
  }
  for (const x of [280, 560, 840]) {
    box(g, x - 24, 34, 48, 612, 16, 0x546686, 0.30);
    line(g, x, 38, x, 642, 0x8ba6ce, 1, 0.23);
  }

  // Lit walkways, planted medians, and service covers give the blocks a readable street scale.
  for (const y of [274, 406]) {
    box(g, 30, y - 2, width - 60, 4, 2, 0xe1d8c8, 0.48);
    for (let x = 42; x < width - 36; x += 54) {
      disk(g, x, y + (y < ROAD.center ? -7 : 7), 2.5, 0xffd583, 0.72);
      box(g, x + 8, y - 2, 18, 4, 2, 0xe1d8c8, 0.26);
    }
  }
  for (const [x, y] of [[258, 220], [847, 456], [541, 211], [580, 477]]) {
    g.lineStyle(2, 0xa9c8d8, 0.36).strokeCircle(x, y, 9);
    line(g, x - 5, y, x + 5, y, 0xa9c8d8, 1, 0.42);
    line(g, x, y - 5, x, y + 5, 0xa9c8d8, 1, 0.42);
  }
  for (const y of [49, 630]) {
    for (const x of [64, 224, 324, 471, 648, 799, 900, 1025]) {
      box(g, x, y, 30, 3, 2, 0x7cbef1, 0.4);
      box(g, x + 4, y + 9, 15, 2, 1, 0xb8e5fe, 0.18);
    }
  }

  const roadHeight = ROAD.bottom - ROAD.top;
  g.fillStyle(0x151b2a).fillRect(0, ROAD.top - 16, width, roadHeight + 32);
  g.fillStyle(0xc7bba8).fillRect(0, ROAD.top - 12, width, roadHeight + 24);
  g.fillStyle(0x66768a).fillRect(0, ROAD.top - 8, width, roadHeight + 16);
  g.fillStyle(0x30394a).fillRect(0, ROAD.top, width, roadHeight);
  g.fillStyle(0x394556).fillRect(0, ROAD.top + 2, width, roadHeight - 4);
  line(g, 0, ROAD.top + 5, width, ROAD.top + 5, 0x7e8996, 1, 0.4);
  line(g, 0, ROAD.bottom - 5, width, ROAD.bottom - 5, 0x202c3e, 1, 0.55);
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
    box(roof, x + 10, y + 15, width + 5, height + 6, 13, INK, 0.56);
    box(roof, x, y - 1, width, height + 3, 12, 0x26344a);
    box(roof, x + 3, y - 18, width - 2, height, 12, color);
    box(roof, x + 9, y - 12, width - 18, height - 13, 8, 0x273950, 0.56);
    roof.lineStyle(2, trim, 0.8).strokeRoundedRect(x + 3, y - 15, width - 6, height - 6, 9);
    line(roof, x + 12, y - 11, x + width - 12, y - 11, 0xffffff, 2, 0.32);
    for (let row = 0; row < 2; row++) {
      for (let window = x + 14; window < x + width - 12; window += 22) {
        box(roof, window, y + 9 + row * 16, 12, 9, 3, 0x263348, 0.9);
        box(roof, window + 2, y + 10 + row * 16, 8, 5, 2, row === index % 2 ? trim : 0xf4d99b, 0.78);
      }
    }
    box(roof, x + width - 42, y - 9, 25, 18, 6, 0x1d2941);
    disk(roof, x + width - 30, y, 4, trim, 0.95);
    box(roof, x + 13, y + height - 20, 91, 19, 6, 0x17243a, 0.96);
    const sign = scene.add.text(x + 19, y + height - 17, DISTRICTS[index], {
      fontFamily: "Segoe UI, sans-serif", fontSize: "9px", fontStyle: "bold",
      color: `#${trim.toString(16).padStart(6, "0")}`, resolution: 2,
    });
    sign.setDepth(y + height + 0.1);
  });
  PLANTERS.forEach((planter, index) => {
    const tree = scene.add.graphics().setDepth(planter.y + planter.height);
    const x = planter.x + 12;
    const y = planter.y + 12;
    disk(tree, x + 5, y + 8, 20, INK, 0.42);
    box(tree, x - 15, y - 8, 30, 25, 8, 0xc5b59c);
    box(tree, x - 12, y - 7, 24, 20, 6, 0x52657a);
    const pink = index % 3 === 1;
    disk(tree, x, y - 8, 18, pink ? 0x904876 : 0x247974);
    disk(tree, x - 7, y - 14, 11, pink ? 0xbd6094 : 0x3fa897);
    disk(tree, x + 6, y - 17, 9, pink ? 0xf48cb5 : 0x6fd6ad);
    disk(tree, x - 9, y - 14, 3, pink ? 0xffc0e0 : 0x93e8b8, 0.72);
  });
}

export function paintVehicle(g: Graphics, car: ArenaVehicle) {
  g.clear().setPosition(car.position.x, car.position.y).setDepth(car.position.y);
  const dir = car.direction;
  g.fillStyle(INK, 0.5).fillEllipse(2, 10, 90, 35);
  polygon(g, 0, 0, [[dir*31,-11],[dir*60,-15],[dir*65,0],[dir*60,15],[dir*31,11]], 0x66778e);
  for (const x of [-25, 22]) {
    box(g, x - 6, -18, 14, 8, 3, 0x141c2b);
    box(g, x - 6, 10, 14, 8, 3, 0x141c2b);
  }
  box(g, -39, -15, 78, 30, 11, 0x151d2c);
  box(g, -36, -15, 72, 27, 10, car.color);
  box(g, -19, -12, 38, 22, 7, 0x1f3446);
  box(g, -15, -10, 13, 17, 5, 0x83c8d2, 0.84);
  box(g, 2, -10, 12, 17, 5, 0x83c8d2, 0.78);
  line(g, -12, -12, 12, -12, 0xffffff, 2, 0.44);
  box(g, -30, -11, 22, 3, 2, 0xffffff, 0.26);
  for (const y of [-9, 5]) {
    box(g, dir * 32 - 2, y, 6, 5, 2, 0xfff4c6);
    box(g, -dir * 32 - 3, y, 6, 5, 2, 0xe76c77);
  }
  box(g, -10, 13, 20, 2, 1, 0x101827, 0.52);
}

export function paintPlayer(g: Graphics, shadow: Graphics, player: ArenaPlayer, elapsedMs: number, stride: number, reduceMotion: boolean) {
  const { x, y } = player.position;
  const tint = BASES[player.slot].color;
  const carrying = player.carryId !== null;
  const strideOffset = player.moving && !reduceMotion ? Math.sin(stride) : 0;
  const idleBreath = !player.moving && !reduceMotion ? Math.sin(elapsedMs / 680) : 0;
  const bob = player.moving ? -Math.abs(strideOffset) * 4 : -idleBreath * 1.3;
  const remaining = Math.max(0, player.recoverUntil - elapsedMs);
  const squash = reduceMotion || !remaining ? 0 : Math.max(0, (remaining - 650) / 250);
  const turn = (player.facing.x * strideOffset * 0.055)
    + (!player.moving && !reduceMotion ? Math.sin(elapsedMs / 1250) * 0.025 : 0)
    + (remaining && !reduceMotion ? Math.sin(remaining / 42) * 0.15 * squash : 0);
  g.clear().setPosition(x, y).setDepth(y + 1)
    .setScale(1 + squash * 0.26 + idleBreath * 0.004, 1 - squash * 0.31 + idleBreath * 0.003).setRotation(turn);
  shadow.clear().setPosition(x, y).setDepth(y + 0.5);
  shadow.fillStyle(INK, 0.62).fillEllipse(3, 10, 43, 18);
  shadow.fillStyle(tint, 0.14).fillEllipse(0, 8, 51, 21);
  shadow.lineStyle(2, remaining ? 0xffaa74 : tint, 0.82).strokeEllipse(0, 8, 43, 18);
  const outline = 0x101b30;
  // Small backpack and bright shoulder pads keep the player's seat color readable at a glance.
  box(g, -12, -4 + bob, 24, 19, 7, outline);
  box(g, -9, -2 + bob, 18, 13, 5, 0x243650);
  box(g, -7, 0 + bob, 14, 4, 2, tint);
  if (carrying) {
    box(g, -5, -1 + bob, 10, 6, 2, 0xffe9ad);
    disk(g, 0, 2 + bob, 2, 0xfff8d6);
  }
  for (const side of [-1, 1]) {
    const footY = 4 + side * strideOffset * 7;
    box(g, side * 8 - 6, footY, 12, 14, 5, outline);
    box(g, side * 8 - 4, footY + 2, 8, 8, 4, 0x91a7b8);
    line(g, side * 8 - 2, footY + 8, side * 8 + 3, footY + 8, GLASS, 1.5, 0.78);
  }
  box(g, -18, -23 + bob, 36, 34, 13, outline);
  box(g, -15, -22 + bob, 30, 29, 11, tint);
  box(g, -12, -20 + bob, 24, 7, 5, 0xffffff, 0.3);
  box(g, -11, -12 + bob, 22, 15, 6, 0x25435d);
  box(g, -8, -10 + bob, 16, 4, 2, carrying ? 0xffd66c : GLASS);
  for (const side of [-1, 1]) {
    const armY = bob + (carrying ? -18 : -7 + side * strideOffset * 5);
    box(g, side * 17 - 6, armY, 12, 15, 5, outline);
    box(g, side * 17 - 4, armY + 2, 8, 10, 4, carrying ? 0xffe4a1 : tint);
    disk(g, side * 17, armY + 13, 4, 0xffd4ae);
  }
  const face = player.facing.x * 5;
  const visorY = -29 + bob + player.facing.y * 2;
  box(g, -20, -39 + bob, 40, 30, 13, outline);
  box(g, -17, -38 + bob, 34, 24, 11, remaining > 790 ? 0xffe3c6 : tint);
  box(g, -13, -38 + bob, 23, 5, 4, 0xffffff, 0.45);
  box(g, -14 + face, visorY - 4, 28, 15, 6, 0x142b43);
  line(g, -10 + face, visorY - 2, 10 + face, visorY - 2, 0x91dcf2, 1.5, 0.62);
  if (player.facing.y > -0.85) {
    for (const eye of [-6, 6]) {
      disk(g, face + eye, visorY + 3, 3.5, remaining ? 0xffd299 : 0x50dfff);
      disk(g, face + eye, visorY + 3, 1.5, 0xffffff);
    }
  } else {
    box(g, -6, visorY + 2, 12, 4, 2, 0x5fa3bd);
  }
  disk(g, -17, -29 + bob, 3, 0xffe397);
  disk(g, 17, -29 + bob, 3, 0xffe397);
  line(g, -9, -35 + bob, 9, -35 + bob, 0xf4ffff, 2, 0.66);
  if (remaining) {
    for (let star = 0; star < 3; star++) {
      const angle = star * Math.PI * 2 / 3 + (reduceMotion ? 0 : remaining / 140);
      polygon(g, Math.cos(angle) * 25, -39 + Math.sin(angle) * 5, [[0,-5],[1,-1],[5,0],[1,1],[0,5],[-1,1],[-5,0],[-1,-1]], 0xffd981);
    }
  }
}

export function paintCard(plate: Graphics, width: number, carried: boolean) {
  plate.clear();
  box(plate, -width / 2 + 3, -14, width + 2, 39, 11, INK, 0.72);
  box(plate, -width / 2, -19, width, 38, 11, carried ? 0xf4b94f : 0x27465c);
  box(plate, -width / 2 + 3, -22, width - 6, 36, 9, carried ? 0xffedb2 : 0xf9fcff);
  box(plate, -width / 2 + 8, -18, width - 16, 3, 1.5, carried ? 0xffcc67 : 0x8bd9ee, 0.86);
  disk(plate, -width / 2 + 13, 0, 3, carried ? 0xa36524 : 0x31668e);
  disk(plate, width / 2 - 13, 0, 3, carried ? 0xa36524 : 0x31668e);
  if (carried) {
    polygon(plate, 0, 15, [[-7,0],[7,0],[0,9]], 0xf4b94f);
    polygon(plate, 0, 12, [[-4,0],[4,0],[0,5]], 0xffedb2);
  }
}

export function paintPickupProgress(graphics: Graphics, progress: number) {
  const amount = Math.max(0, Math.min(1, progress));
  graphics.clear();
  if (amount <= 0) return;
  graphics.fillStyle(0x14263d, 0.92).fillRoundedRect(-23, 25, 46, 7, 3.5);
  graphics.fillStyle(0x39c6ed, 1).fillRoundedRect(-21, 26.5, 42 * amount, 4, 2);
}

export function paintFeedback(g: Graphics, kind: "pickup" | "drop" | "hit" | "correct" | "wrong", progress: number, reduced: boolean) {
  const colors = { pickup: 0x83e9ff, drop: 0xffb371, hit: 0xffb371, correct: 0x86f3b9, wrong: 0xff91a5 };
  const impact = kind === "hit" || kind === "drop";
  const radius = reduced ? 30 : 16 + progress * (kind === "correct" ? 68 : impact ? 52 : 43);
  const opacity = 1 - progress;
  const color = colors[kind];
  g.clear().lineStyle(kind === "correct" ? 3 : 2, color, opacity * 0.9).strokeCircle(0, 0, radius);
  g.lineStyle(1, color, opacity * 0.58).strokeCircle(0, 0, radius + 7);
  if (kind === "correct" && !reduced) g.lineStyle(1.5, 0xc5ffe0, opacity * 0.65).strokeCircle(0, 0, radius * 0.68);
  if (reduced) return;
  const particleCount = impact ? 10 : kind === "correct" ? 8 : 6;
  for (let index = 0; index < particleCount; index++) {
    const angle = index * Math.PI * 2 / particleCount + progress * (impact ? -0.72 : 0.18);
    const travel = radius * (0.62 + (index % 3) * 0.13);
    const x = Math.cos(angle) * travel;
    const y = Math.sin(angle) * travel;
    if (impact && index % 2 === 0) {
      polygon(g, x, y, [[0,-5],[1.4,-1.4],[5,0],[1.4,1.4],[0,5],[-1.4,1.4],[-5,0],[-1.4,-1.4]], 0xffe29c, 0.65 + opacity * 0.35);
    } else {
      disk(g, x, y, (kind === "correct" ? 2.4 : 2) * opacity + 0.6, color, opacity);
    }
  }
}

export function paintGuidance(g: Graphics, time: number, reduced: boolean) {
  const pulse = reduced ? 0.72 : 0.45 + (Math.sin(time / 260) + 1) * 0.18;
  g.clear().lineStyle(2.2, 0xffe18b, pulse).strokeRoundedRect(-7, -25, 14, 13, 5);
  disk(g, 0, -19, 2.2, 0xffe18b, pulse);
  if (!reduced) {
    line(g, -4, -11, 0, -6, 0xffe18b, 1.6, pulse);
    line(g, 4, -11, 0, -6, 0xffe18b, 1.6, pulse);
  }
}
