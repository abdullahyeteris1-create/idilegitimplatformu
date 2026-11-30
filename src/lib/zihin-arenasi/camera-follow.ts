const MAX_FOLLOW_DELTA_MS = 50;

export function followCameraCoordinate(current: number, target: number, deltaMs: number, responseMs = 105) {
  if (!Number.isFinite(current) || !Number.isFinite(target) || !Number.isFinite(deltaMs) || responseMs <= 0) return target;
  const alpha = 1 - Math.exp(-Math.min(Math.max(0, deltaMs), MAX_FOLLOW_DELTA_MS) / responseMs);
  return current + (target - current) * alpha;
}
