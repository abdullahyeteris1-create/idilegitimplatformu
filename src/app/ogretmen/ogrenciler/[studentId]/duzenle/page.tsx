import { AppShell } from "@/components/layout/AppShell";
import { PanelCard } from "@/components/ui/PanelCard";
import { TEACHER_NAV_ITEMS } from "@/lib/constants/teacherNavigation";
import { EditStudentFormClient } from "./EditStudentFormClient";
import { TeacherOnly } from "@/components/auth/TeacherOnly";

export default function EditStudentPage() {
  return (
    <AppShell
      title="Öğrenciyi Düzenle"
      subtitle="Mevcut öğrenci bilgilerini güncelleyebilirsin. İsteğe bağlı alanları boş bırakabilirsin."
      navItems={TEACHER_NAV_ITEMS}
    >
      <TeacherOnly>
        <PanelCard title="Öğrenci Bilgileri" subtitle="Değişiklikler kaydedildikten sonra öğrenci listesine dönersin.">
          <EditStudentFormClient />
        </PanelCard>
      </TeacherOnly>
    </AppShell>
  );
}
