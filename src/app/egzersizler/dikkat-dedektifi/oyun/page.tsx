import type { Metadata } from "next";
import { DikkatDedektifiEntry } from "@/dikkat-dedektifi/DikkatDedektifiEntry";

export const metadata: Metadata = {
  title: "Dikkat Dedektifi Oyun | İdil Eğitim Platformu",
  description: "Dikkat Dedektifi tam ekran tek oyunculu eğitim çalışması.",
};

export default function DikkatDedektifiGamePage() {
  return <DikkatDedektifiEntry autoStart />;
}
