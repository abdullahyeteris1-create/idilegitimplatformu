"use client";
import { useEffect, useState } from "react";
import { getCurrentStudentId } from "@/lib/auth/auth";
import DetectiveApp from "@/dikkat-dedektifi/App";

export function DikkatDedektifiEntry({ autoStart = false }: { autoStart?: boolean }) {
  const [studentId, setStudentId] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) setStudentId(getCurrentStudentId()); });
    return () => { active = false; };
  }, []);
  if (!studentId) return <main className="mx-auto flex min-h-[60vh] max-w-3xl items-center justify-center p-6 text-center"><p className="rounded-2xl border border-amber-200 bg-amber-50 p-6 font-semibold text-slate-800">Öğrenci oturumu doğrulanıyor. Lütfen yeniden giriş yapıp tekrar deneyin.</p></main>;
  return <DetectiveApp studentId={studentId} autoStart={autoStart} />;
}
