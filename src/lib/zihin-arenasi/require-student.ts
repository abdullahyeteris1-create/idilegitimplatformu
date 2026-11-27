import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { STUDENT_SESSION_COOKIE_NAME } from "@/lib/auth/studentSession";
import { verifyStudentAccessToken } from "@/lib/auth/verifyStudentAccess";
import { canAccessArenaStudent, isArenaEnabled } from "./access";

export async function requireArenaStudent() {
  if (!isArenaEnabled()) notFound();
  const store = await cookies();
  const access = await verifyStudentAccessToken(store.get(STUDENT_SESSION_COOKIE_NAME)?.value ?? "");
  if (!access.ok) redirect("/giris");
  if (!canAccessArenaStudent(access.studentId)) notFound();
}
