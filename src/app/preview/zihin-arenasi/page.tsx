import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isArenaEnabled } from "@/lib/zihin-arenasi/access";
import ArenaPreview from "@/components/zihin-arenasi/ArenaPreview";

export const metadata: Metadata = {
  title: "Zihin Arenası · Neon Şehir",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function ArenaPreviewPage() {
  if (process.env.NODE_ENV !== "development" || !isArenaEnabled()) notFound();
  return <ArenaPreview />;
}
