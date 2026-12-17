"use client";

import { useEffect, useRef, useState } from "react";
import { useAssignmentTask } from "@/components/assignments/AssignmentTaskProvider";
import { saveExerciseResultSecure } from "@/lib/results/secureResultStorage";
import styles from "./parca-dedektifi.module.css";

type Completion = {
  mode: "swap" | "rotate" | "slide";
  imageId: string;
  imageTitle: string;
  imageCategory: string;
  pieces: number;
  seconds: number;
  moves: number;
  hints: number;
  referenceViews: number;
  completedPercent: number;
};

export function ParcaDedektifiGame() {
  const hostRef = useRef<HTMLDivElement>(null);
  const task = useAssignmentTask();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    shadow.replaceChildren();
    let cleanup: (() => void) | undefined;

    void (async () => {
      try {
        const response = await fetch("/exercise-visuals/parca-dedektifi/game.html", { cache: "force-cache" });
        if (!response.ok) throw new Error("Oyun dosyas? y?klenemedi.");
        const source = await response.text();
        if (cancelled) return;
        const doc = new DOMParser().parseFromString(source, "text/html");
        for (const style of doc.querySelectorAll("style")) {
          const copy = document.createElement("style");
          copy.textContent = (style.textContent ?? "")
            .replace(/(^|})\s*:root\s*\{/g, "$1:host {")
            .replace(/(^|})\s*body\s*\{/g, "$1:host {") + `\n:host .pd-fullscreen-toggle{position:fixed;z-index:100;right:1rem;top:1rem;min-height:44px;padding:.65rem 1rem;border:1px solid #ffffff42;border-radius:12px;background:#1a2442;color:white;font-weight:750;box-shadow:0 5px 16px #10183230;touch-action:manipulation}:host(.pd-fullscreen-fallback){position:fixed;z-index:90;inset:0;overflow:auto;background:#f2f4fa}:host(.pd-fullscreen-fallback) .shell{min-height:100dvh}`;
          shadow.append(copy);
        }
        const markup = document.createElement("div");
        markup.innerHTML = doc.body.innerHTML.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
        shadow.append(markup);

        const originalGetById = document.getElementById.bind(document);
        const scopedGetById = (id: string) => shadow.querySelector(`#${CSS.escape(id)}`) as HTMLElement | null ?? originalGetById(id);
        document.getElementById = scopedGetById;
        (window as Window & { __PARCA_DEDEKTIFI_SETTINGS__?: Record<string, unknown> }).__PARCA_DEDEKTIFI_SETTINGS__ = task?.settings ?? {};
        const loadExternalScript = (src: string) => new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.src = src;
          script.onload = () => { script.remove(); resolve(); };
          script.onerror = () => { script.remove(); reject(new Error("Oyun g?rselleri y?klenemedi.")); };
          document.body.append(script);
        });
        const scripts = [...doc.querySelectorAll("script")];
        for (const original of scripts) {
          if (original.src) {
            await loadExternalScript(original.getAttribute("src")!);
            continue;
          }
          if (!original.textContent) continue;
          const script = document.createElement("script");
          script.textContent = original.textContent;
          document.body.append(script);
          script.remove();
        }

        const onComplete = (event: Event) => {
          const detail = (event as CustomEvent<Completion>).detail;
          if (!detail || (!Number.isInteger(detail.pieces) || detail.pieces < 4 || detail.pieces > 400)) return;
          setSaving(true);
          setMessage("Sonucun kaydediliyor…");
          void saveExerciseResultSecure({
            exerciseType: "parca-dedektifi",
            exerciseTitle: "Parça Dedektifi",
            score: detail.pieces,
            successRate: detail.completedPercent,
            correctCount: detail.pieces,
            wrongCount: 0,
            durationSeconds: Math.max(1, detail.seconds),
            details: {
              puzzleType: detail.mode,
              imageId: detail.imageId.slice(0, 100),
              imageTitle: detail.imageTitle.slice(0, 160),
              category: detail.imageCategory.slice(0, 80),
              pieceCount: detail.pieces,
              moveCount: detail.moves,
              hintCount: detail.hints,
              referenceViewCount: detail.referenceViews,
              completedPercent: detail.completedPercent,
            },
          }).then(() => setMessage("Tamamlandı. Sonucun öğretmen paneline kaydedildi."))
            .catch(() => setMessage("Sonuç kaydedilemedi. Bağlantını kontrol edip öğretmeninden destek iste."))
            .finally(() => setSaving(false));
        };
        window.addEventListener("parca-dedektifi:completed", onComplete);
        const fullscreenButton = document.createElement("button");
        fullscreenButton.type = "button";
        fullscreenButton.className = "pd-fullscreen-toggle";
        fullscreenButton.textContent = "Tam ekran";
        fullscreenButton.setAttribute("aria-label", "Oyunu tam ekranda aç");
        fullscreenButton.onclick = async () => {
          try {
            if (document.fullscreenElement === host) await document.exitFullscreen();
            else if (host.requestFullscreen) await host.requestFullscreen();
            else host.classList.add("pd-fullscreen-fallback");
          } catch {
            host.classList.toggle("pd-fullscreen-fallback");
          }
        };
        shadow.append(fullscreenButton);
        const onFullscreen = () => { fullscreenButton.textContent = document.fullscreenElement === host ? "Tam ekrandan çık" : "Tam ekran"; };
        document.addEventListener("fullscreenchange", onFullscreen);
        setLoading(false);

        cleanup = () => {
          window.dispatchEvent(new Event("parca-dedektifi:dispose"));
          window.removeEventListener("parca-dedektifi:completed", onComplete);
          document.removeEventListener("fullscreenchange", onFullscreen);
          if (document.getElementById === scopedGetById) document.getElementById = originalGetById;
          delete (window as Window & { __PARCA_DEDEKTIFI_SETTINGS__?: Record<string, unknown> }).__PARCA_DEDEKTIFI_SETTINGS__;
        };
      } catch (error) {
        if (!cancelled) setMessage(error instanceof Error ? error.message : "Oyun yüklenemedi.");
        setLoading(false);
      }
    })();

    return () => { cancelled = true; cleanup?.(); };
  }, [task]);

  return (
    <section className={styles.shell} aria-label="Parça Dedektifi oyunu">
      {loading ? <p className={styles.loading}>Oyun hazırlanıyor…</p> : null}
      <div ref={hostRef} className={styles.gameHost} />
      {message ? <p className={styles.status} role="status">{message}</p> : null}
      {saving ? <p className={styles.saving} aria-live="polite">Sonucun güvenli şekilde kaydediliyor…</p> : null}
    </section>
  );
}
