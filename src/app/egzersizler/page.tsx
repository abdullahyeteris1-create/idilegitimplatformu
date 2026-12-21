import type { Metadata } from "next";
import { Suspense } from "react";
import { StudentCatalogAppearance } from "@/components/catalog-appearance/StudentCatalogAppearance";
import { getParagraphExerciseAccess } from "@/lib/paragraph-exercises/paragraphAccess";
import { canAccessArenaStudent } from "@/lib/zihin-arenasi/access";

export const metadata: Metadata = {
  title: "Egzersizler | İDİL Hızlı Okuma",
  description: "Dikkat, okuma, hafıza ve anlama becerilerini geliştiren çalışmalar.",
};

export default async function ExercisesPage() {
  const paragraphAccess = await getParagraphExerciseAccess();
  return (
    <Suspense fallback={null}>
      <StudentCatalogAppearance studentId={paragraphAccess.studentId} paragraphExercisesEnabled={paragraphAccess.authenticated && paragraphAccess.enabled} showArena={paragraphAccess.studentId ? canAccessArenaStudent(paragraphAccess.studentId) : false} />
    </Suspense>
  );
}
