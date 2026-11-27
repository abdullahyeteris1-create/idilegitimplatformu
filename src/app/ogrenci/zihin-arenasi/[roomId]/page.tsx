import { notFound } from "next/navigation";
import PlatformArenaRoomClient from "@/components/zihin-arenasi/PlatformArenaRoomClient";
import styles from "@/components/zihin-arenasi/platform.module.css";
import { isArenaUUID } from "@/lib/zihin-arenasi/platform";
import { requireArenaStudent } from "@/lib/zihin-arenasi/require-student";

export const dynamic = "force-dynamic";

export default async function StudentArenaRoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  await requireArenaStudent();
  const { roomId } = await params;
  if (!isArenaUUID(roomId)) notFound();
  return <main className={styles.page}><div className={styles.pageInner}>
    <h1>Zihin Arenası</h1>
    <PlatformArenaRoomClient roomId={roomId} role="student" />
  </div></main>;
}
