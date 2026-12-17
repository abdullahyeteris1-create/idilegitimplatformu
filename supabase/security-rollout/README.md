# Kademeli anonim erişim daraltma

Bu klasördeki SQL dosyaları **manuel rollout adımlarıdır**; `supabase/migrations` içine konmadıkları için `db push` tarafından otomatik uygulanmazlar. Her adım production öncesi yedek, change window, onay ve salt okunur ön kontrol gerektirir. Hiçbir geri alma öğrenci veya sonuç tablolarına anon erişimi geri açmaz.

supabase/migrations/20261217140000_harden_public_schema_access.sql mevcut güvenlik dalındaki eski all-at-once migration’dır; bu runbook ile birlikte uygulanmamalı, çünkü onay ve bağımlılık kapılarını atlar. Runbook SQL’leri manuel çalıştırılırsa Supabase CLI migration geçmişine otomatik kayıt olmaz. Resmî takip aracı, şema adımı gerçekten uygulandıktan sonra supabase migration repair <version> --status applied --remote komutudur; bu aşamada komut çalıştırılmadı. Production’daki eski/eksik migration history uzlaşması bitmeden db push güvenli değildir.

| Adım | SQL | Tablolar / kapsam | Ön koşul |
|---|---|---|---|
| A | `01_content_tables.sql` | `text_library`, `question_library`, `reading_tests` | Öğrenci okuma ve içerik yönetimi yolları sunucu API’sine taşınmış olmalı. |
| B | `02_school_operations.sql` | `courses`, `daily_assignment_items`, `daily_assignments`, `lessons`, `measurements`, `reports`, `schedules` | Ödev, ders, ölçüm, rapor ve program akışları imzalı oturum doğrulayan API üzerinden smoke test edilmeli. |
| C | `03_student_identity_and_results.sql` | `students`, `exercise_results` | Eski istemci geçişi, oturum/öğrenci sahipliği ve sonuç idempotency testleri tamamlanmalı. Bu en yüksek riskli aşamadır. |
| D | `04_public_rpc_execute.sql` | Public şemadaki anon üzerinden çalıştırılabilen fonksiyonlar | Kodun RPC çağrıları sunucuya taşınmış olmalı; `authenticated` ve `service_role` için önceden etkin execute izinleri korunur. |
| E | `05_future_object_defaults.sql` | Migration sahibinin gelecekte oluşturacağı tablolar, sequence ve fonksiyonlar | Gerçek migration owner rolü doğrulanmalı; `pg_default_acl` sonuçları ön/son karşılaştırılmalı. |

Production katalog sorgusunda 12 tabloda doğrudan anon tablo izinleri, aynı tabloların toplam 161 sütununda anon `SELECT/INSERT/UPDATE/REFERENCES` izinleri ve yedi tabloda anon policy bulundu. `public` rolüne ait sütun izni ve anon/PUBLIC sequence izni sorgu sonucunda bulunmadı. Sütun grant’leri ilgili tablo grubuyla aynı A/B/C adımında kaldırılır.

Her tablo adımı anon ve `PUBLIC` tablo **ve sütun** izinlerini kaldırır, o tablolardaki anon/PUBLIC RLS politikalarını kaldırır ve RLS’i açık bırakır. Sütun izinleri ayrıca iptal edilir; tablo seviyesindeki `REVOKE` tek başına bunları kaldırmaz. Sunucu API’leri service-role istemcisi kullanır. `authenticated` rolüne tablo grant’i eklenmez. Mevcut uygulama Supabase Auth JWT’siyle değil imzalı HTTP-only uygulama oturumuyla yetki verdiğinden RLS’e `auth.uid()` politikası eklenmez.

## Uygulama öncesi / sonrası kontroller

Her adım öncesi ve sonrası salt okunur kontroller:

```sql
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'PUBLIC')
order by table_name, grantee, privilege_type;

select tablename, policyname, roles, cmd
from pg_policies
where schemaname = 'public'
  and ('anon' = any(roles) or 'public' = any(roles))
order by tablename, policyname;
```

Uygulama doğrulaması: anon `SELECT/INSERT/UPDATE/DELETE` reddedilir; sentetik öğrenci, öğretmen ve yönetici oturumları kendi API kapsamlarında çalışır; başka öğrenci kimliğiyle sonuç yazma/reassign reddedilir; okuma, ödev, rapor, içerik ve multiplayer broadcast smoke testleri geçer.

## Geri alma

Öncelik sunucu uygulamasını düzeltmek veya önceki uyumlu API build’ine dönmektir. Hata anında anon grant/policy geri yüklemeyin. İçerik okunamıyorsa yalnız server API’deki içerik yolu düzeltilebilir; kişisel kayıtlar ve sonuçlar için doğrudan anon erişim hiçbir aşamada geri açılmaz. Bir SQL adımının ters işlemi gerekirse DBA, gerçek production grants/policies snapshot’ından yalnız gerekli en dar yetkiyi ve sahiplik koşulunu yeniden kurmalı; bu klasörde bilinçli olarak geniş izinli rollback SQL’i yoktur.

## Doğrulanamayan bağımlılıklar

Kaynak ağacında tarayıcıdan hassas tabloya `.from()` sorgusu bulunmadı. Ancak production’da saklanmış eski bundle’lar, dış uygulamalar/entegrasyonlar ve başka Supabase publishable-key kullanıcıları bu kod deposundan doğrulanamaz. Kapanıştan önce Vercel/CDN bundle envanteri, Data API erişim logları ve dış istemci sahipleri doğrulanmalıdır. Realtime kullanımı oyun odalarında broadcast’tir; bu tablo ACL değişikliğinden ayrı olarak kanal yetkileri gerçek oturumlarla smoke test edilmelidir.
