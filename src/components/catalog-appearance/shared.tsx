import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { PreviewExerciseGroup } from "@/components/exercises-preview/exercisePreviewGroups";
import { StudentSidebarBrand, StudentSidebarNavigation } from "@/components/student-panel-preview/StudentSidebarNavigation";
import { exerciseCovers } from "./visuals";
export type CatalogViewProps = { groups: PreviewExerciseGroup[]; activeGroup: PreviewExerciseGroup; onSelect: (id: string) => void; selector: ReactNode; studentName?: string; showArena?: boolean };
const categoryIds = ["eye", "brain-exercises", "attention", "focus", "word-games", "fluency", "memory", "assessment", "paragraph-exercises"];
const palette = ["#009dcc", "#f57d15", "#e143a6", "#8f50e3", "#00aa65", "#228ae8", "#dc4c94", "#0ba9aa", "#598f89"];
export function categoryIndex(id: string) { return Math.max(0, categoryIds.indexOf(id)); }
export function categoryStyle(id: string): CSSProperties { return { "--color": palette[categoryIndex(id)] } as CSSProperties; }
export function categoryArt(kind: "island" | "object", id: string) { return `/catalog-appearance/${kind}-${String(categoryIndex(id) + 1).padStart(2, "0")}.webp`; }
export function Art({ src, alt = "", className, eager = false }: { src: string; alt?: string; className?: string; eager?: boolean }) {
  return <Image src={src} alt={alt} className={className} width={480} height={420} unoptimized loading={eager ? "eager" : "lazy"} />;
}
export function Brand() { return <StudentSidebarBrand placement="header" />; }
export function CategoryLinks({ groups, activeGroup, onSelect }: CatalogViewProps) { return <>{groups.map(group => <button type="button" key={group.id} aria-pressed={group.id === activeGroup.id} className={`side-category ${group.id === activeGroup.id ? "selected" : ""}`} onClick={() => onSelect(group.id)}><span className="nav-mark" style={categoryStyle(group.id)} />{group.title}</button>)}</>; }
export function StudentLinks({ showArena }: { showArena?: boolean }) {
  return <StudentSidebarNavigation className="catalog-student-navigation" showArena={showArena} />;
}
export function MobileStudentNavigation({ showArena }: { showArena?: boolean }) {
  return <details className="appearance-mobile-nav"><summary aria-label="Öğrenci menüsünü aç">☰</summary><StudentLinks showArena={showArena} /></details>;
}
export function GameCovers({ group, style }: { group: PreviewExerciseGroup; style: "store-game" | "studio-game" | "mission-game" }) {
  const modes = ["Ka\u00E7 tane?", "Bul ve i\u015Faretle", "Tek farkl\u0131", "\u00C7ift hedef", "Haf\u0131za"];
  return <>{group.exercises.map(exercise => <Link href={exercise.href} prefetch={false} key={exercise.slug} className={style + (exercise.premium ? " store-detective" : "")} aria-label={exercise.title + " Â· " + (exercise.premium ? "Oyuna ba\u015Fla" : "\u00C7al\u0131\u015Fmaya ba\u015Fla")} data-exercise-slug={exercise.slug}>
    {exercise.premium ? <>
      <div className="art detective-art"><Art src={exercise.image ?? exerciseCovers[exercise.slug]} alt="Dikkat Dedektifi keşif dünyaları" /><span className="detective-flag">Ke\u015Fif Serisi</span></div>
      <div className="game-copy"><span className="game-overline">G\u00D6RSEL D\u0130KKAT</span><h3>{exercise.title}</h3><p>{exercise.description}</p><div className="detective-modes">{modes.map(mode => <span key={mode}>{mode}</span>)}</div><span className="game-action">Oyuna Ba\u015Fla <span aria-hidden="true">â†—</span></span></div>
    </> : <>
      <div className="art"><Art src={exercise.image ?? exerciseCovers[exercise.slug]} alt={exercise.title + " kapak illüstrasyonu"} /><span className="play" aria-hidden="true">â–¶</span></div>
      <div className="game-copy"><span className="game-overline">{group.title}</span><h3>{exercise.title}</h3><span className="game-action">Çalışmaya başla <span aria-hidden="true">â†—</span></span></div>
    </>}
  </Link>)}</>;
}
export function JumpButton({ children }: { children: ReactNode }) { return <button type="button" onClick={() => document.getElementById("catalog-tasks")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })}>{children}</button>; }
