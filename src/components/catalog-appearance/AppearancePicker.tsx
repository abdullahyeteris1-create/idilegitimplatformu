"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { CATALOG_APPEARANCES, type CatalogAppearance } from "./preference";
import styles from "./picker.module.css";
const labels = { classic: "Klasik", dynamic: "Dinamik", modern: "Modern", explore: "Keşif" };
const descriptions = { classic: "Mevcut panel ve temaların", dynamic: "Canlı oyun dünyası", modern: "Ferah zihin stüdyosu", explore: "İzometrik keşif haritası" };
export function AppearancePicker({ value, onChange }: { value: CatalogAppearance; onChange: (value: CatalogAppearance) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [open]);
  return <div className={styles.picker} ref={root}>
    <button ref={trigger} type="button" className={styles.trigger} aria-expanded={open} onClick={() => setOpen(!open)} aria-label={`Görünüm seç: ${labels[value]}`}><span aria-hidden="true">▦</span> Görünüm <strong>{labels[value]}</strong><span aria-hidden="true">⌄</span></button>
    {open && <div className={styles.choices} role="group" aria-label="Katalog görünümü">
      <p>Öğrenme alanını kişiselleştir</p>
      <div className={styles.grid}>{CATALOG_APPEARANCES.map(option => <button type="button" key={option} aria-pressed={option === value} onClick={() => { onChange(option); setOpen(false); trigger.current?.focus(); }}>
        <Image src={`/catalog-appearance/previews/${option}.webp`} alt="" width={240} height={150} sizes="150px" loading="lazy" />
        <strong>{labels[option]} {option === value && <span aria-hidden="true">✓</span>}</strong><small>{descriptions[option]}</small>
      </button>)}</div><small className={styles.note}>Renk teması tercihinden bağımsızdır.</small>
    </div>}
  </div>;
}
