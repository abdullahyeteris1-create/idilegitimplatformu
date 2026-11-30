import { INPUT_MS, SNAPSHOT_MS, type ArenaFrame, type MatchSnapshot, type MovementPacket } from "@/lib/zihin-arenasi/network";
import { applyArenaMovement, type ArenaInput, type ArenaPlayer } from "@/lib/zihin-arenasi/simulation";
import type { BaseSlot, Point } from "@/lib/zihin-arenasi/neon-city";

export type ArenaFeed = {
  current?: MatchSnapshot;
  previous?: MatchSnapshot;
  receivedAt: number;
  connected: boolean;
  batches?: { receivedAt: number; events: MatchSnapshot["events"] }[];
};

export type NetworkGame = {
  slot: BaseSlot | null;
  feed: { current: ArenaFeed };
  send: (packet: MovementPacket) => void;
};

function mix(first: Point, second: Point, progress: number): Point {
  if (Math.abs(first.x - second.x) > 500) return second;
  return { x: first.x + (second.x - first.x) * progress, y: first.y + (second.y - first.y) * progress };
}

function predict(player: ArenaPlayer, input: ArenaInput, duration: number) {
  let remaining = duration;
  while (remaining > 0) {
    const step = Math.min(20, remaining);
    applyArenaMovement(player, input, step);
    remaining -= step;
  }
}

export function createNetworkMotion(network: NetworkGame) {
  let lastSnapshot: MatchSnapshot | undefined;
  let predicted: ArenaPlayer | undefined;
  let lastSent = -Infinity;
  let sequence = 0;
  let pickupQueued = false;
  let pending: { seq: number; input: ArenaInput; ms: number }[] = [];

  return {
    read(input: ArenaInput, wallTime: number, delta: number): { frame: ArenaFrame; events: MatchSnapshot["events"]; changedMatch: boolean } | undefined {
      const feed = network.feed.current;
      const { current, previous, receivedAt, connected } = feed;
      if (!current) return;
      const serverPlayer = current.players.find((player) => player.slot === network.slot);
      const playing = connected && network.slot !== null && current.phase === "playing" && !current.task?.revealSeconds;
      const changed = lastSnapshot !== current;
      const changedMatch = changed && lastSnapshot?.match !== current.match;
      pickupQueued = playing && ((pickupQueued && !changedMatch) || input.pickup === true);
      const events = (feed.batches ?? []).flatMap((batch) => wallTime - batch.receivedAt < 700 ? batch.events : []);
      feed.batches = [];
      if (changed) {
        if (changedMatch || !playing || !serverPlayer || serverPlayer.recoverUntil > current.elapsedMs) pending = [];
        pending = pending.filter((entry) => entry.seq > current.ack);
        sequence = Math.max(sequence, current.ack);
        predicted = serverPlayer && { ...serverPlayer };
        if (predicted) for (const entry of pending) predict(predicted, entry.input, entry.ms);
        lastSnapshot = current;
      }
      if (playing && wallTime - lastSent >= INPUT_MS) {
        lastSent = wallTime;
        const packet = { x: input.x, y: input.y, seq: ++sequence, ...(pickupQueued ? { pickup: true } : {}) };
        pickupQueued = false;
        network.send(packet);
        pending.push({ seq: packet.seq, input, ms: 0 });
        if (pending.length > 10) pending.shift();
      }
      if (playing && predicted && serverPlayer && serverPlayer.recoverUntil <= current.elapsedMs) {
        const duration = Math.min(33, delta);
        const latest = pending.at(-1);
        if (latest) latest.ms = Math.min(160, latest.ms + duration);
        predict(predicted, input, duration);
      }
      const progress = Math.max(0, Math.min(1, (wallTime - receivedAt) / SNAPSHOT_MS));
      const before = previous?.match === current.match ? previous : undefined;
      const players = current.players.map((player) => {
        if (player.slot === network.slot && predicted && playing) return predicted;
        const earlier = before?.players.find((entry) => entry.slot === player.slot);
        return earlier && player.online !== false ? { ...player, position: mix(earlier.position, player.position, progress) } : player;
      });
      const vehicles = current.vehicles.map((vehicle, index) => {
        const earlier = before?.vehicles[index];
        return earlier ? { ...vehicle, position: mix(earlier.position, vehicle.position, progress) } : vehicle;
      });
      return { frame: { ...current, players, vehicles }, events, changedMatch };
    },
  };
}
