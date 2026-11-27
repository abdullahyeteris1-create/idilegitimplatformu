import Link from "next/link";
import PlatformArenaEntry from "@/components/zihin-arenasi/PlatformArenaEntry";
import styles from "@/components/zihin-arenasi/platform.module.css";
import { requireArenaStudent } from "@/lib/zihin-arenasi/require-student";

export const dynamic = "force-dynamic";

export default async function StudentArenaPage() {
  await requireArenaStudent();
  return <main className={styles.page}><div className={styles.pageInner}>
    <Link href="/ogrenci">Öğrenci Paneli</Link>
    <h1>Zihin Arenası</h1>
    <PlatformArenaEntry role="student" />
  </div></main>;
}
