import type { BaseSlot } from "./neon-city";
import type { ArenaSettings } from "./modes";

export const PLATFORM_ROOM_TYPE = "zihin-platform";
export const PLATFORM_API = "/api/zihin-arenasi";
export const TEACHER_ARENA = "/ogretmen/idil-panel/zihin-arenasi";
export const STUDENT_ARENA = "/ogrenci/zihin-arenasi";

export type PlatformSeat = { studentId: string; name: string; slot: BaseSlot };
export type PlatformMatch = { id: string; roomId: string; owner: string; seconds: number; settings: ArenaSettings; roster: PlatformSeat[] };
export type ArenaTicketClaims = { match: string; subject: string } & (
  { role: "player"; slot: BaseSlot } | { role: "spectator"; slot: null }
);
export type MatchScore = { slot: BaseSlot; score: number; correct: number; wrong: number; completedTasks: number; longestTask: number };
export type SavedMatch = { id: string; status: "active" | "completed" | "cancelled"; createdAt: string; finishedAt: string | null };
export type SavedScore = MatchScore & { name: string; accuracy: number; rank: number };
export type PlatformRoomView = {
  id: string; code: string; status: "waiting" | "playing" | "finished" | "closed";
  capacity: number; seconds: number; settings: ArenaSettings; slot: BaseSlot | null;
  members: { name: string; slot: BaseSlot; ready: boolean; studentId?: string }[];
  match: SavedMatch | null; provisioned: boolean; history: SavedMatch[]; results: SavedScore[];
};
export type PlatformRoomSummary = Pick<PlatformRoomView, "id" | "code" | "status" | "settings">;

export function matchRoomId(matchId: string) { return `arena-${matchId}`; }

export function isArenaUUID(value: unknown): value is string {
  return typeof value === "string" && /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value);
}

export function isBaseSlot(value: unknown): value is BaseSlot {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 6;
}
