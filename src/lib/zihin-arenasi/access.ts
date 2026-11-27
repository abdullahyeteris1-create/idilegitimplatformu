import "server-only";

import { isArenaUUID } from "./platform";

export function isArenaEnabled() {
  return process.env.ARENA_ENABLED === "true";
}

function accessMode() {
  if (!isArenaEnabled()) return "off";
  return process.env.ARENA_ACCESS?.trim() || "pilot";
}

// The existing platform authenticates one configured admin identity. Callers
// must verify the admin session before applying this account-level policy.
export function canAccessArenaTeacher() {
  const mode = accessMode();
  if (mode === "all") return true;
  const current = process.env.ADMIN_USERNAME?.trim();
  const pilot = process.env.ARENA_PILOT_TEACHER_USERNAME?.trim();
  return mode === "pilot" && Boolean(current && pilot && current === pilot);
}

export function canAccessArenaStudent(id: string) {
  if (!isArenaUUID(id)) return false;
  const mode = accessMode();
  if (mode === "all") return true;
  if (mode !== "pilot") return false;
  const allowlist = process.env.ARENA_PILOT_STUDENT_IDS?.split(",").map((value) => value.trim().toLowerCase());
  return Boolean(allowlist?.length && allowlist.every(isArenaUUID) && allowlist.includes(id.toLowerCase()));
}
