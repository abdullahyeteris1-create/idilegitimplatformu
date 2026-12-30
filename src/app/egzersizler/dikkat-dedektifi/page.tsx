import type { Metadata } from "next";
import { DikkatDedektifiEntry } from "@/dikkat-dedektifi/DikkatDedektifiEntry";

export const metadata: Metadata = {
  title: "Dikkat Dedektifi | İdil Eğitim Platformu",
  description: "Beş oyun moduyla görsel dikkat, odaklanma ve hafıza çalışması.",
};

export default function DikkatDedektifiPage() {
  return <DikkatDedektifiEntry />;
}
