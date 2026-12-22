import { redirect } from "next/navigation";
import { AttentionMazeExerciseClient } from "./AttentionMazeExerciseClient";
import { hasExistingInactiveExerciseTask } from "@/lib/assignments/inactiveExerciseLaunch";

export default async function AttentionMazePage({
  searchParams,
}: {
  searchParams: Promise<{ assignmentItemId?: string | string[]; programTaskId?: string | string[] }>;
}) {
  if (!(await hasExistingInactiveExerciseTask("dikkat-labirenti", await searchParams))) {
    redirect("/egzersizler");
  }

  return <AttentionMazeExerciseClient />;
}
