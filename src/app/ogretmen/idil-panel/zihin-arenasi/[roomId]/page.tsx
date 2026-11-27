import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import PlatformArenaRoomClient from "@/components/zihin-arenasi/PlatformArenaRoomClient";
import { requireArenaTeacher } from "@/lib/zihin-arenasi/require-teacher";
import { TEACHER_NAV_ITEMS } from "@/lib/constants/teacherNavigation";
import { isArenaUUID } from "@/lib/zihin-arenasi/platform";

export const dynamic = "force-dynamic";

export default async function TeacherArenaRoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  await requireArenaTeacher();
  const { roomId } = await params;
  if (!isArenaUUID(roomId)) notFound();
  return <AppShell title="Zihin Arenası" subtitle="Oda yönetimi ve canlı maç" navItems={TEACHER_NAV_ITEMS} wide>
    <PlatformArenaRoomClient roomId={roomId} role="teacher" />
  </AppShell>;
}
