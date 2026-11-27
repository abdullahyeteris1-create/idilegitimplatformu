import { AppShell } from "@/components/layout/AppShell";
import PlatformArenaEntry from "@/components/zihin-arenasi/PlatformArenaEntry";
import { requireArenaTeacher } from "@/lib/zihin-arenasi/require-teacher";
import { TEACHER_NAV_ITEMS } from "@/lib/constants/teacherNavigation";

export const dynamic = "force-dynamic";

export default async function TeacherArenaPage() {
  await requireArenaTeacher();
  return <AppShell title="Zihin Arenası" subtitle="Oyun odası oluşturun, öğrencileri bekleyin ve maçı canlı izleyin." navItems={TEACHER_NAV_ITEMS} wide>
    <PlatformArenaEntry role="teacher" />
  </AppShell>;
}
