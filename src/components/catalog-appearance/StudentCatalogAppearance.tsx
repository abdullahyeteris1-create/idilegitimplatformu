"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, type ComponentProps } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { buildPreviewExerciseGroups, resolvePreviewGroupId } from "@/components/exercises-preview/exercisePreviewGroups";
import { AppearancePicker } from "./AppearancePicker";
import { readCatalogAppearance, writeCatalogAppearance, type CatalogAppearance } from "./preference";
import type { StudentPanelPreview } from "@/components/student-panel-preview/StudentPanelPreview";

const ClassicDashboard = dynamic(() => import("@/components/student-panel-preview/StudentPanelPreview").then(m => m.StudentPanelPreview));
const ClassicCatalog = dynamic(() => import("@/components/exercises-preview/ExercisesCenterShell").then(m => m.ExercisesCenterShell));
const DynamicCatalog = dynamic(() => import("./DynamicCatalog"));
const ModernCatalog = dynamic(() => import("./ModernCatalog"));
const ExplorationCatalog = dynamic(() => import("./ExplorationCatalog"));
type Props = { studentId: string | null; paragraphExercisesEnabled?: boolean; showArena?: boolean; dashboardProps?: ComponentProps<typeof StudentPanelPreview> };
export function StudentCatalogAppearance({ studentId, paragraphExercisesEnabled = false, showArena = false, dashboardProps }: Props) {
  const [preference, setPreference] = useState<{ studentId: string | null; value: CatalogAppearance } | null>(null);
  const appearance = preference?.studentId === studentId ? preference.value : "classic";
  const router = useRouter(); const pathname = usePathname(); const searchParams = useSearchParams();
  const groups = useMemo(() => buildPreviewExerciseGroups(paragraphExercisesEnabled), [paragraphExercisesEnabled]);
  const activeId = resolvePreviewGroupId(searchParams.get("category"), groups);
  const activeGroup = groups.find(group => group.id === activeId) ?? groups[0];
  useEffect(() => {
    const sync = () => {
      let value: CatalogAppearance = "classic";
      try { value = readCatalogAppearance(window.localStorage, studentId); } catch { /* blocked browser storage */ }
      setPreference({ studentId, value });
    };
    const timer = window.setTimeout(sync, 0);
    window.addEventListener("storage", sync);
    return () => { window.clearTimeout(timer); window.removeEventListener("storage", sync); };
  }, [studentId]);
  const change = (value: CatalogAppearance) => {
    setPreference({ studentId, value });
    try { writeCatalogAppearance(window.localStorage, studentId, value); } catch { /* Selection is usable without persistence. */ }
  };
  const selector = <AppearancePicker value={appearance} onChange={change} />;
  // Read this student's preference before mounting any view, including Classic.
  // This avoids loading Classic's components and images for a saved new view.
  if (!preference || preference.studentId !== studentId) return <div role="status" className="min-h-screen p-8 text-sm">Görünüm hazırlanıyor…</div>;
  if (appearance === "classic") return dashboardProps
    ? <ClassicDashboard {...dashboardProps} catalogAppearanceSelector={selector} />
    : <ClassicCatalog paragraphExercisesEnabled={paragraphExercisesEnabled} catalogAppearanceSelector={selector} />;
  const selectGroup = (id: string) => {
    if (!groups.some(g => g.id === id)) return;
    const next = new URLSearchParams(searchParams.toString()); next.set("category", id);
    router.replace(`${pathname}?${next}`, { scroll: false });
    window.setTimeout(() => document.getElementById("catalog-tasks")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" }), 100);
  };
  const Component = appearance === "dynamic" ? DynamicCatalog : appearance === "modern" ? ModernCatalog : ExplorationCatalog;
  return <Component groups={groups} activeGroup={activeGroup} onSelect={selectGroup} selector={selector} showArena={dashboardProps?.showArena ?? showArena} studentName={dashboardProps?.authenticatedStudent.name} />;
}
