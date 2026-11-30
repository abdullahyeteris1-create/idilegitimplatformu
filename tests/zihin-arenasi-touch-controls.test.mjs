import assert from "node:assert/strict";
import test from "node:test";
import { chooseJoystickCorner, normalizeJoystickInput } from "../src/lib/zihin-arenasi/touch-controls.ts";

test("joystick has a small dead zone and analog response at phone and tablet sizes", () => {
  for (const size of [78, 88, 98]) {
    assert.deepEqual(normalizeJoystickInput(size / 2, size / 2, size, size), { x: 0, y: 0 });
    assert.deepEqual(normalizeJoystickInput(size / 2 + size * 0.04, size / 2, size, size), { x: 0, y: 0 });
    const half = normalizeJoystickInput(size / 2 + size * 0.16, size / 2, size, size);
    assert.ok(half.x > 0 && half.x < 1);
    assert.equal(half.y, 0);
    const edge = normalizeJoystickInput(size, size / 2, size, size);
    assert.ok(Math.abs(Math.hypot(edge.x, edge.y) - 1) < 1e-9);
  }
});

test("diagonal joystick input stays normalized and invalid bounds are harmless", () => {
  const input = normalizeJoystickInput(98, 98, 98, 98);
  assert.ok(Math.abs(Math.hypot(input.x, input.y) - 1) < 1e-9);
  assert.deepEqual(normalizeJoystickInput(0, 0, 0, 88), { x: 0, y: 0 });
});

test("joystick chooses a clear corner for phone, tablet, and desktop viewports", () => {
  for (const [width, height] of [[360, 640], [768, 1024], [1440, 900]]) {
    assert.equal(chooseJoystickCorner([{ x: 55, y: height - 55 }], width, height, Math.min(98, width * 0.22)), "top-right");
    assert.equal(chooseJoystickCorner([], width, height, Math.min(98, width * 0.22)), "bottom-left");
  }
});
