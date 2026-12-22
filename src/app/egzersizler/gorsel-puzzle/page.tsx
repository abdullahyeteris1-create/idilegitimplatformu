import { redirect } from "next/navigation";
import { VisualPuzzleExerciseClient } from "./VisualPuzzleExerciseClient";
import { hasExistingInactiveExerciseTask } from "@/lib/assignments/inactiveExerciseLaunch";

export default async function VisualPuzzleExercisePage({
  searchParams,
}: {
  searchParams: Promise<{ assignmentItemId?: string | string[]; programTaskId?: string | string[] }>;
}) {
  if (!(await hasExistingInactiveExerciseTask("gorsel-puzzle", await searchParams))) {
    redirect("/egzersizler");
  }

  return <VisualPuzzleExerciseClient />;
}
