import { cookies } from "next/headers";
import { STUDENT_SESSION_COOKIE_NAME } from "@/lib/auth/studentSession";
import { verifyStudentAccessToken } from "@/lib/auth/verifyStudentAccess";
import { getAssignmentItemById } from "@/lib/assignments/assignmentRepository";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type LaunchSearchParams = {
  assignmentItemId?: string | string[];
  programTaskId?: string | string[];
};

function singleParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Retired exercises can only open through an existing, student-owned task.
 * The task and exercise match are read from the server-side records so query
 * parameters alone never grant access. Existing stored tasks remain usable.
 */
export async function hasExistingInactiveExerciseTask(
  exerciseSlug: string,
  searchParams: LaunchSearchParams,
): Promise<boolean> {
  const assignmentItemId = singleParam(searchParams.assignmentItemId);
  const programTaskId = singleParam(searchParams.programTaskId);
  if (Boolean(assignmentItemId) === Boolean(programTaskId)) return false;

  const cookieStore = await cookies();
  const access = await verifyStudentAccessToken(
    cookieStore.get(STUDENT_SESSION_COOKIE_NAME)?.value ?? "",
  );
  if (!access.ok) return false;

  const supabase = getSupabaseServerClient();
  if (!supabase) return false;

  if (assignmentItemId) {
    const item = await getAssignmentItemById(supabase, assignmentItemId);
    return Boolean(
      item &&
        item.studentId === access.studentId &&
        item.exerciseSlug === exerciseSlug &&
        (item.status === "pending" || item.status === "started"),
    );
  }

  const { data: task, error } = await supabase
    .from("student_assignment_program_tasks")
    .select("student_id,exercise_slug,status")
    .eq("id", programTaskId)
    .maybeSingle();

  return Boolean(
    !error &&
      task &&
      String(task.student_id ?? "") === access.studentId &&
      String(task.exercise_slug ?? "") === exerciseSlug &&
      task.status !== "completed" &&
      task.status !== "skipped",
  );
}
