import "server-only";

import { notFound } from "next/navigation";
import { requireTeacherSession } from "@/lib/auth/teacherSession";
import { canAccessArenaTeacher, isArenaEnabled } from "./access";

export async function requireArenaTeacher() {
  if (!isArenaEnabled()) notFound();
  await requireTeacherSession();
  if (!canAccessArenaTeacher()) notFound();
}
