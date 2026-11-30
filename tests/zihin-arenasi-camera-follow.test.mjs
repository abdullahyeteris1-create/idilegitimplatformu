import assert from "node:assert/strict";
import test from "node:test";
import { followCameraCoordinate } from "../src/lib/zihin-arenasi/camera-follow.ts";

test("camera follows with a smooth, monotonic response without overshooting", () => {
  const next = followCameraCoordinate(100, 200, 16);
  assert.ok(next > 100 && next < 200);
  assert.ok(followCameraCoordinate(next, 200, 16) > next);
  assert.equal(followCameraCoordinate(200, 200, 16), 200);
});

test("camera catch-up is bounded after a paused or background tab", () => {
  assert.equal(followCameraCoordinate(0, 100, 500), followCameraCoordinate(0, 100, 50));
  assert.equal(followCameraCoordinate(0, 100, 0), 0);
});
