import Link from "next/link";
import ArenaPrototype from "@/components/zihin-arenasi/ArenaPrototype";
import styles from "@/components/zihin-arenasi/platform.module.css";
import { STUDENT_ARENA } from "@/lib/zihin-arenasi/platform";
import { requireArenaStudent } from "@/lib/zihin-arenasi/require-student";

export const dynamic = "force-dynamic";

export default async function StudentSoloArenaPage() {
  await requireArenaStudent();
  return <div className={styles.page}>
    <div className={styles.pageInner}><Link href={STUDENT_ARENA}>Arena girişine dön</Link></div>
    <ArenaPrototype />
  </div>;
}
