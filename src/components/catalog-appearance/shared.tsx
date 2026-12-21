import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { PreviewExerciseGroup } from "@/components/exercises-preview/exercisePreviewGroups";
import { navItems } from "@/components/student-panel-preview/data";
import { exerciseCovers } from "./visuals";
export type CatalogViewProps = { groups: PreviewExerciseGroup[]; activeGroup: PreviewExerciseGroup; onSelect: (id: string) => void; selector: ReactNode; studentName?: string; showArena?: boolean };
const categoryIds = ["eye", "brain-exercises", "attention", "focus", "word-games", "fluency", "memory", "assessment", "paragraph-exercises"];
const palette = ["#009dcc", "#f57d15", "#e143a6", "#8f50e3", "#00aa65", "#228ae8", "#dc4c94", "#0ba9aa", "#598f89"];
const worlds = ["Göz Adası", "Beyin Kalesi", "Algı Gözlemevi", "Odak Tapınağı", "Zekâ Kasabası", "Metin Ormanı", "Hafıza Labirenti", "Anlama Vadisi", "Paragraf Kanyonu"];
export function categoryIndex(id: string) { return Math.max(0, categoryIds.indexOf(id)); }
export function worldName(id: string) { return worlds[categoryIndex(id)]; }
export function categoryStyle(id: string): CSSProperties { return { "--color": palette[categoryIndex(id)] } as CSSProperties; }
export function categoryArt(kind: "island" | "object", id: string) { return `/catalog-appearance/${kind}-${String(categoryIndex(id) + 1).padStart(2, "0")}.webp`; }
export function Art({ src, alt = "", className, eager = false }: { src: string; alt?: string; className?: string; eager?: boolean }) {
  return <Image src={src} alt={alt} className={className} width={480} height={420} unoptimized loading={eager ? "eager" : "lazy"} />;
}
export function Brand() { return <Link href="/ogrenci" className="brand" aria-label="İdil Eğitim öğrenci paneli"><span className="brand-symbol" aria-hidden="true">i</span><span>İdil<span className="brand-sub">EĞİTİM</span></span></Link>; }
export function CategoryLinks({ groups, activeGroup, onSelect }: CatalogViewProps) { return <>{groups.map(group => <button type="button" key={group.id} aria-pressed={group.id === activeGroup.id} className={`side-category ${group.id === activeGroup.id ? "selected" : ""}`} onClick={() => onSelect(group.id)}><span className="nav-mark" style={categoryStyle(group.id)} />{group.title}</button>)}</>; }
export function StudentLinks({ showArena }: { showArena?: boolean }) {
  return <nav className="student-links" aria-label="Öğrenci bağlantıları">{navItems.filter(item => item.href && item.href !== "/ogrenci-paneli-onizleme" && (item.label !== "Zihin Arenası" || showArena)).map(item => <Link key={item.label} href={item.href!} prefetch={false}>{item.label}</Link>)}</nav>;
}
export function MobileStudentNavigation({ showArena }: { showArena?: boolean }) {
  return <details className="appearance-mobile-nav"><summary aria-label="Öğrenci menüsü">☰</summary><StudentLinks showArena={showArena} /></details>;
}
export function GameCovers({ group, style }: { group: PreviewExerciseGroup; style: "store-game" | "studio-game" | "mission-game" }) {
  return <>{group.exercises.map(exercise => <Link href={exercise.href} prefetch={false} key={exercise.slug} className={style} aria-label={`${exercise.title} · Çalışmaya başla`} data-exercise-slug={exercise.slug}>
    <div className="art"><Art src={exerciseCovers[exercise.slug]} alt={`${exercise.title} kapak illüstrasyonu`} /><span className="play" aria-hidden="true">▶</span></div>
    <div className="game-copy"><span className="game-overline">{group.title}</span><h3>{exercise.title}</h3><span className="game-action">Çalışmaya başla <span aria-hidden="true">↗</span></span></div>
  </Link>)}</>;
}
export function JumpButton({ children }: { children: ReactNode }) { return <button type="button" onClick={() => document.getElementById("catalog-tasks")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })}>{children}</button>; }
