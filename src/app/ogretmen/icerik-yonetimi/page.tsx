import { AppShell } from "@/components/layout/AppShell";
import { TEACHER_NAV_ITEMS } from "@/lib/constants/teacherNavigation";
import { ContentManagementClient } from "./ContentManagementClient";
import { TeacherOnly } from "@/components/auth/TeacherOnly";

export default function ContentManagementPage() {
  return (
    <AppShell
      title="İçerik Yönetimi"
      subtitle="Egzersiz metinleri, kelime havuzları, soru setleri ve ayarları için öğretmen yönetim merkezi."
      navItems={TEACHER_NAV_ITEMS}
      compactHeader
      wide
    >
      <TeacherOnly>
        <ContentManagementClient />
      </TeacherOnly>
    </AppShell>
  );
}
