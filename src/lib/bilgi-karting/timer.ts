/**
 * Continue a server-calculated countdown using elapsed time on the local
 * monotonic clock. This avoids comparing the browser wall clock with the
 * timestamp written by Postgres.
 */
export function getSnapshotSecondsLeft(snapshotSecondsLeft: number, elapsedSinceSnapshotMs: number): number {
  if (!Number.isFinite(snapshotSecondsLeft) || !Number.isFinite(elapsedSinceSnapshotMs)) return 0;
  const elapsedSeconds = Math.floor(Math.max(0, elapsedSinceSnapshotMs) / 1000);
  return Math.max(0, Math.floor(snapshotSecondsLeft) - elapsedSeconds);
}
