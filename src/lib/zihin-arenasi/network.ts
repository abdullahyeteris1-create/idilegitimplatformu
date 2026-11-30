import type { BaseSlot } from "./neon-city";
import type { ArenaEvent, ArenaState } from "./simulation";
import { deliveryAccuracy, viewMemoryTask, type ArenaSettings, type TaskView } from "./modes";

export const ARENA_PORT = 3217;
export const MATCH_DURATIONS = [60, 90, 120, 180] as const;
export const SERVER_TICK_MS = 50;
export const SNAPSHOT_MS = 100;
export const INPUT_MS = 80;
export const RECONNECT_SECONDS = 30;
export const ARENA_RESUME_KEY = "idil.arena.resume";

export type ArenaMember = { slot: BaseSlot; name: string; ready: boolean; connected: boolean };
export type LobbyView = { code: string; capacity: number; seconds: number; owner: BaseSlot; slot: BaseSlot; members: ArenaMember[]; settings: ArenaSettings };
export type ArenaFrame = Pick<ArenaState, "players" | "cards" | "vehicles" | "phase" | "phaseMs" | "elapsedMs" | "durationMs" | "settings">
  & { names?: Partial<Record<BaseSlot, string>> };
export type MatchSnapshot = ArenaFrame & { revision: number; match: number; ack: number; events: ArenaEvent[]; task?: TaskView };
export type MovementPacket = { x: number; y: number; seq: number; pickup?: boolean };
export type ArenaResult = {
  slot: BaseSlot; name: string; score: number; correct: number; wrong: number; rank: number;
  accuracy: number; completedTasks: number; longestTask: number;
};

export function makeMatchFrame(state: ArenaState, viewer: BaseSlot | null): ArenaFrame & { task?: TaskView } {
  const { players, cards, vehicles, phase, phaseMs, elapsedMs, durationMs, settings } = state;
  const ownTask = players.find((player) => player.slot === viewer)?.task;
  return {
    phase, phaseMs, elapsedMs, durationMs, settings, vehicles,
    players: players.map(({ slot, position, facing, moving, carryId, recoverUntil, score, correct, wrong, online, target, completedTasks, longestTask }) => ({
      slot, position, facing, moving, carryId, recoverUntil, score, correct, wrong, online, completedTasks, longestTask,
      ...(slot === viewer && target ? { target } : {}),
    })),
    cards: cards.map(({ id, word, spawn, refreshAt, location, targetSlot, reserved }) => ({
      id, word, spawn, refreshAt, location, targetSlot, reserved,
    })),
    task: viewMemoryTask(ownTask, elapsedMs, phase === "playing"),
  };
}

export function parseMovement(value: unknown, after: number): MovementPacket | undefined {
  if (!value || typeof value !== "object") return;
  const { x, y, seq, pickup } = value as Partial<MovementPacket>;
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)
    || Math.abs(x) > 1 || Math.abs(y) > 1 || typeof seq !== "number" || !Number.isSafeInteger(seq) || seq <= after) return;
  if (pickup !== undefined && typeof pickup !== "boolean") return;
  return pickup ? { x, y, seq, pickup } : { x, y, seq };
}

export function rankArena(frame: ArenaFrame, members: readonly ArenaMember[]): ArenaResult[] {
  const scores = frame.players.map(({ slot, score, correct, wrong, completedTasks = 0, longestTask = 0 }) => ({
    slot, score, correct, wrong, rank: 0,
    accuracy: deliveryAccuracy(correct, wrong), completedTasks, longestTask,
    name: members.find((member) => member.slot === slot)?.name ?? `Oyuncu ${slot + 1}`,
  })).sort((left, right) => right.score - left.score || left.wrong - right.wrong || left.slot - right.slot);
  scores.forEach((entry, index) => {
    const previous = scores[index - 1];
    entry.rank = previous && previous.score === entry.score && previous.wrong === entry.wrong ? previous.rank : index + 1;
  });
  return scores;
}
