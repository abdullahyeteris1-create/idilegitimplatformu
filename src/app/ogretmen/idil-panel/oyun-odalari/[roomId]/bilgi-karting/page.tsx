import { AppShell } from "@/components/layout/AppShell";
import { BilgiKartingMultiplayerClient } from "@/components/bilgi-karting/BilgiKartingMultiplayerClient";
import { requireTeacherSession } from "@/lib/auth/teacherSession";
import { TEACHER_NAV_ITEMS } from "@/lib/constants/teacherNavigation";

export default async function TeacherBilgiKartingPage({ params }: { params: Promise<{ roomId: string }> }) {
  await requireTeacherSession();
  const { roomId } = await params;
  return (
    <AppShell title="Bilgi Karting" subtitle="Canlı bilgi yarışı · 2–6 öğrenci" navItems={TEACHER_NAV_ITEMS} wide>
      <BilgiKartingMultiplayerClient roomId={roomId} role="teacher" />
    </AppShell>
  );
}
