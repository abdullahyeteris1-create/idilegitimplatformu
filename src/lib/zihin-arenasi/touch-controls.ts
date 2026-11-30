import type { Point } from "./neon-city";

export type JoystickCorner = "bottom-left" | "bottom-right" | "top-left" | "top-right";

const JOYSTICK_CORNERS: readonly JoystickCorner[] = [
  "bottom-left", "bottom-right", "top-left", "top-right",
];

export function normalizeJoystickInput(localX: number, localY: number, width: number, height: number): Point {
  if (!(width > 0) || !(height > 0)) return { x: 0, y: 0 };
  const radius = Math.min(width, height) * 0.32;
  const x = (localX - width / 2) / radius;
  const y = (localY - height / 2) / radius;
  const magnitude = Math.hypot(x, y);
  const deadZone = 0.13;
  if (!Number.isFinite(magnitude) || magnitude <= deadZone) return { x: 0, y: 0 };
  const strength = Math.min(1, (magnitude - deadZone) / (1 - deadZone));
  return { x: x / magnitude * strength, y: y / magnitude * strength };
}

function distanceFromCircleToCard(x: number, y: number, center: Point, radius: number) {
  return Math.max(0, Math.hypot(x - center.x, y - center.y) - radius);
}

export function chooseJoystickCorner(
  cards: readonly Point[],
  width: number,
  height: number,
  joystickSize: number,
  margin = 12,
): JoystickCorner {
  const size = Math.max(0, Math.min(joystickSize, width - margin * 2, height - margin * 2));
  const radius = size / 2;
  let best: JoystickCorner = "bottom-left";
  let bestClearance = -1;
  for (const corner of JOYSTICK_CORNERS) {
    const x = corner.endsWith("left") ? margin + radius : width - margin - radius;
    const y = corner.startsWith("top") ? margin + radius : height - margin - radius;
    const clearance = cards.reduce((nearest, card) => Math.min(nearest, distanceFromCircleToCard(x, y, card, radius + 14)), Infinity);
    if (clearance > bestClearance) {
      best = corner;
      bestClearance = clearance;
    }
  }
  return best;
}
