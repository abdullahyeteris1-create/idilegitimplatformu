# Stage 8 — Migration uzlaştırma ve güvenli dağıtım hazırlığı

Tarih: 2026-12-17
İncelenen RC: `release-candidate/parca-dedektifi-secure` @ `4d8c94f7bfad4acc0e1daff6abc0b94c4be7982c`
Üretim Supabase projesi: `bmcmqahfmaftmdjfhfsk` (yalnızca migration ve katalog metadata'sı okundu)

## Yönetici özeti

Üretim `schema_migrations` geçmişinde 52 kayıt, RC'de 48 migration dosyası var. Sürüm kimliği kesişimi 42; üretimde olup RC'de olmayan 10; RC'de olup üretimde olmayan 6. Üretim migration listesi yalnızca sürüm ve ad tutuyor; uygulanmış SQL gövdelerine erişim yok. Bu yüzden 42 ortak kaydın SQL gövdelerinin gerçekten aynı olduğu kanıtlanamadı.

İlk dokuz üretim-özel paragraf migration'ı yerel `paragraph-exams-production-release` dalında farklı sürüm numaralarıyla muhtemel karşılıklara sahip. Ad ve işlev benzerliği eşdeğerlik kanıtı değildir. Üretim-özel arena migration'ının tam sürümüne ait kod yerel `feature/zihin-arenasi` geçmişinde bulunuyor; RC dışı özelliktir. RC'deki `question_library` migration'ı üretimde zaten mevcut şemaya uyuyor, ancak tablo migration geçmişinde kayıtlı değil. Bu drift, geçmişe yazı yazmadan çözümlenmeden migration zinciri güvenli şekilde uzlaştırılamaz.

**Karar:** `db push --dry-run`, `migration repair`, `db push`, migration uygulama veya üretim yazması yapılmadı. Güvenle eşleştirilemeyen uygulanmış 10 sürüm nedeniyle migration dry-run koşulu karşılanmıyor. Güvenli ilerleme için önce eksik dokuz paragraf migration'ının üretimdeki SQL kaynakları bulunmalı ve birebir karşılaştırılmalı; arena kaydının kaynağı doğrulanmalı; manuel oluşturulmuş `question_library` şeması için kayıt stratejisi belirlenmeli.

## Sayım yöntemi ve sınırlar

- Üretim listesi, Supabase `list_migrations` salt okunur çağrısından alındı; yalnızca 52 adet `version,name` alanı döndü.
- RC listesi, `supabase/migrations` altındaki dosya adlarından alındı: 48 dosya.
- Eşleşme sadece 14 haneli sürüm kimliğiyle yapıldı. Ortak 42 ad RC dosya adlarıyla eşleşiyor.
- Eski migration dosyaları değiştirilmedi. Stage 7'de RC'ye eklenen question-library migration'ı dışındaki migration farkları Stage 8'de değişmedi.
- Üretimin migration SQL gövdeleri, uzak dal kodu veya yedekleri mevcut inceleme yüzeyinde bulunamadı. Bu nedenle ortak dosyalar için hash veya gövde eşitliği iddia edilmez.
- Üretim uygulama verisi okunmadı. Katalog/metaveri ve migration geçmişi dışında satır içeriği sorgulanmadı.

## Üretimde bulunan ve RC'de aynı sürüm dosyası bulunan 42 migration

Bu satırların üretim durumu: `migration history'de applied`. Kaynak: aynı adlı RC dosyası. İşlev, migration dosyasının adı/SQL'i üzerinden tanımlanmıştır; üretimde çalışmış SQL ile birebir eşitlik doğrulanmamıştır. Öneri: geçmiş uzlaştırması çözülene dek bu dosyaları değiştirmeyin; kaynak SQL'leri üretimden/CI artefaktlarından edinip sürüm başına hash karşılaştırması yapın.

| Sürüm | RC kaynağı | İşlev özeti | Üretim durumu | Öneri |
|---|---|---|---|---|
| 20260716093000 | `daily_assignments.sql` | Günlük ödev şeması | Uygulanmış | Gövde doğrulaması bekle |
| 20260720135116 | `student_access_session_fields.sql` | Öğrenci oturum alanları | Uygulanmış | Gövde doğrulaması bekle |
| 20260721103000 | `increment_student_session_version_rpc.sql` | Oturum sürümü RPC'si | Uygulanmış | Gövde doğrulaması bekle |
| 20260721120000 | `add_missing_student_profile_fields.sql` | Öğrenci profil alanları | Uygulanmış | Gövde doğrulaması bekle |
| 20260722002549 | `rename_long_story_category.sql` | İçerik kategorisi adı | Uygulanmış | Gövde doğrulaması bekle |
| 20260723090000 | `create_student_assignment_program_system.sql` | Öğrenci programı şeması | Uygulanmış | Gövde doğrulaması bekle |
| 20260724100000 | `create_student_assignment_program_rpc.sql` | Program atama RPC'leri | Uygulanmış | Gövde doğrulaması bekle |
| 20260725090000 | `repair_active_assignment_eye_brain_tasks_rpc.sql` | Program görev RPC düzeltmesi | Uygulanmış | Gövde doğrulaması bekle |
| 20260725120000 | `complete_student_assignment_program_task_rpc.sql` | Program görev tamamlama RPC'si | Uygulanmış | Gövde doğrulaması bekle |
| 20260725140000 | `create_program_template_tasks.sql` | Program şablon görevleri | Uygulanmış | Gövde doğrulaması bekle |
| 20260725150000 | `manual_template_program_rpcs.sql` | �?ablon program RPC'leri | Uygulanmış | Gövde doğrulaması bekle |
| 20260725160000 | `task_completion_on_time_expiry.sql` | Görev zaman/sonlanma kuralları | Uygulanmış | Gövde doğrulaması bekle |
| 20260725170000 | `create_education_program_template_system.sql` | Eğitim programı şablonları | Uygulanmış | Gövde doğrulaması bekle |
| 20260725180000 | `create_student_education_program_system.sql` | Öğrenci eğitim programları | Uygulanmış | Gövde doğrulaması bekle |
| 20260725190000 | `start_education_program_task_rpc.sql` | Program görevi başlatma RPC'si | Uygulanmış | Gövde doğrulaması bekle |
| 20260725200000 | `complete_education_program_task_rpc.sql` | Eğitim görevi tamamlama RPC'si | Uygulanmış | Gövde doğrulaması bekle |
| 20260728010000 | `duplicate_education_program_template_rpc.sql` | Program şablon RPC'si | Uygulanmış | Gövde doğrulaması bekle |
| 20260728020000 | `sync_assign_education_program_template_exercise_whitelist.sql` | Ödev egzersiz izin listesi | Uygulanmış | Gövde doğrulaması bekle |
| 20260728100000 | `create_student_xp_system.sql` | Öğrenci XP şeması | Uygulanmış | Gövde doğrulaması bekle |
| 20260728150000 | `add_phase_1b_xp_idempotency.sql` | XP idempotency | Uygulanmış | Gövde doğrulaması bekle |
| 20260728170000 | `phase_1c_transactional_result_xp_and_summary_repair.sql` | Sonuç/XP işlemi ve özet onarımı | Uygulanmış | Gövde doğrulaması bekle |
| 20260728171000 | `phase_1c_education_program_task_xp_atomic.sql` | Görev XP atomikliği | Uygulanmış | Gövde doğrulaması bekle |
| 20260728173000 | `add_completed_student_status.sql` | Tamamlanmış öğrenci durumu | Uygulanmış | Gövde doğrulaması bekle |
| 20260729100000 | `create_similar_word_pools.sql` | Benzer kelime havuzları | Uygulanmış | Gövde doğrulaması bekle |
| 20260729120000 | `create_tachistoscope_words.sql` | Anlık görüntü kelimeleri | Uygulanmış | Gövde doğrulaması bekle |
| 20260729130000 | `create_two_side_focus_word_sets.sql` | İki taraflı odak kelime setleri | Uygulanmış | Gövde doğrulaması bekle |
| 20260729220000 | `add_cift_tarafli_odak_to_exercise_whitelist.sql` | Egzersiz izin listesi | Uygulanmış | Gövde doğrulaması bekle |
| 20260729230000 | `add_goz_kaslari_to_exercise_whitelist.sql` | Egzersiz izin listesi | Uygulanmış | Gövde doğrulaması bekle |
| 20260730130000 | `add_13_nokta_emoji_takip_to_exercise_whitelist.sql` | Egzersiz izin listesi | Uygulanmış | Gövde doğrulaması bekle |
| 20260730140000 | `add_buyuyen_sekiller_altigen_to_exercise_whitelist.sql` | Egzersiz izin listesi | Uygulanmış | Gövde doğrulaması bekle |
| 20260730150000 | `add_school_name_to_students.sql` | Okul alanı | Uygulanmış | Gövde doğrulaması bekle |
| 20260731100000 | `add_student_password_hash_fields.sql` | Öğrenci parola hash alanları | Uygulanmış | Gövde doğrulaması bekle |
| 20260731130000 | `secure_student_password_writes_v1.sql` | Parola yazım güvenliği | Uygulanmış | Gövde doğrulaması bekle |
| 20260804120000 | `add_kelime_yarisi_to_exercise_whitelist.sql` | Egzersiz izin listesi | Uygulanmış | Gövde doğrulaması bekle |
| 20260804130000 | `remove_kelime_yarisi_from_exercise_whitelist.sql` | Egzersiz izin listesinden çıkarma | Uygulanmış | Gövde doğrulaması bekle |
| 20260804160000 | `readd_kelime_yarisi_to_exercise_whitelist.sql` | Egzersiz izin listesine ekleme | Uygulanmış | Gövde doğrulaması bekle |
| 20260810120000 | `repair_education_program_assignment_whitelist.sql` | Atama izin listesi onarımı | Uygulanmış | Gövde doğrulaması bekle |
| 20260812130000 | `create_multiplayer_game_rooms.sql` | Çok oyunculu odalar | Uygulanmış | Gövde doğrulaması bekle |
| 20260812140000 | `fix_multiplayer_room_code_random_bytes_schema.sql` | Oda kodu üretim şeması onarımı | Uygulanmış | Gövde doğrulaması bekle |
| 20260812150000 | `create_memory_race_games.sql` | Hafıza yarışı | Uygulanmış | Gövde doğrulaması bekle |
| 20260812160000 | `add_tatli_dukkani_to_exercise_whitelist.sql` | Egzersiz izin listesi | Uygulanmış | Gövde doğrulaması bekle |
| 20260812170000 | `add_kayip_nesne_to_exercise_whitelist.sql` | Egzersiz izin listesi | Uygulanmış | Gövde doğrulaması bekle |

## Üretimde olup RC'de aynı sürüm dosyası olmayan 10 migration

| Üretim sürümü/adı | Bulunan kaynak | İşlev ve üretim durumu | Önerilen işlem |
|---|---|---|---|
| `20260913214059 add_paragraph_exercises_access` | Yerel `paragraph-exams-production-release` dalında `20260914100000_add_paragraph_exercises_access.sql` adayı | Paragraf egzersiz erişimi; üretimde applied. Sürüm farklı, SQL eşitliği bilinmiyor. | Üretimde uygulanan SQL artefaktını bulun; diff/hash olmadan eşleştirmeyin. |
| `20260914171715 create_paragraph_questions` | Aynı dalda `20260914120000_create_paragraph_questions.sql` adayı | Paragraf soru şeması; applied. | SQL kaynağını doğrulayın. |
| `20260914175140 repair_paragraph_question_encoding` | Aynı dalda `20260914183000_repair_paragraph_question_encoding.sql` adayı | Soru metni kodlama onarımı; applied. | SQL kaynağını doğrulayın. |
| `20260914231338 20260915100000_add_paragraph_question_idempotency` | Aynı dalda `20260915100000_add_paragraph_question_idempotency.sql` adayı | Paragraf soru idempotency; applied. Ad alanı eski dosya adını içeriyor. | Migration API isim/sürüm uyumsuzluğunu ve SQL'i doğrulayın. |
| `20260915220332 20260915120000_add_paragraph_question_bank_v2` | Aynı dalda `20260915120000_add_paragraph_question_bank_v2.sql` adayı | Soru bankası v2; applied. Ad alanı eski dosya adını içeriyor. | SQL kaynağını doğrulayın. |
| `20260920114155 allow_four_option_paragraph_questions` | Aynı dalda `20260920100000_allow_four_option_paragraph_questions.sql` adayı | Dört seçenekli sorular; applied. | SQL kaynağını doğrulayın. |
| `20260920233950 20260921120000_paragraph_exam_force_delete` | Aynı dalda `20260921120000_paragraph_exam_force_delete.sql` adayı | Deneme silme davranışı; applied. | SQL kaynağını doğrulayın. |
| `20260921113017 20260921150000_repair_paragraph_exam_force_delete_status_guard` | Aynı dalda `20260921150000_repair_paragraph_exam_force_delete_status_guard.sql` adayı | Silme durumu koruması; applied. | SQL kaynağını doğrulayın. |
| `20260921173837 prevent_paragraph_exam_retakes` | Aynı dalda `20260922100000_prevent_paragraph_exam_retakes.sql` adayı | Deneme tekrar kısıtı; applied. | SQL kaynağını doğrulayın. |
| `20261126173247 create_zihin_arena_platform` | Yerel `feature/zihin-arenasi` dalı, commit `218f445471dc0a12b9a4c96249b43e0ffd195737` | Arena tabloları/çok oyunculu oyun; production catalog'da ilgili arena tabloları mevcut. | RC'ye taşımayın; RC dışı özelliktir. Kaynak/işlevi arşivleyin ve geçmiş kaydını mevcut kaynakla doğrulayın. |

Paragraf kaynak dalı `paragraph-exams-production-release` yerel Git'te mevcut, ancak aynı adla uzak GitHub dalı bulunamadı. Uzakta ilişkili `codex/paragraph-exams-phase3a` ve diğer paragraf dalları var; bunlar production SQL eşitliği kanıtı değildir. Eksik dosyalar tahmin edilerek üretilmedi.

## RC'de olup üretim geçmişinde bulunmayan 6 migration

| RC sürümü/dosyası | İşlev/bağımlılık | Üretim durumu | Öneri |
|---|---|---|---|
| `20260813120000_add_saray_dedektifi_to_exercise_whitelist.sql` | `assign_education_program_template_v1` egzersiz allowlist'ine Saray Dedektifi ekler; eğitim programı RPC'sine bağlı. | History'de yok; üretim RPC tanımında slug yok. | Üretim iş kuralı ve geriye uyumluluk onayıyla, API/istemci hazır olduktan sonra ayrı aşamada uygula. |
| `20260813130000_add_anlik_goruntu_to_exercise_whitelist.sql` | Aynı RPC allowlist'ine Anlık Görüntü ekler. | History'de yok; slug yok. | Aynı allowlist kontrolü ve sentetik ödev testi sonrası uygula. |
| `20261217120000_add_parca_dedektifi_to_exercise_whitelist.sql` | RPC allowlist'ine Parça Dedektifi ekler; ödev sistemiyle bağlı. | History'de yok; slug yok. | Uygulama ve ödev akışı deploy edildikten sonra, sürümlenmiş şema adımı olarak uygula. |
| `20261217130000_add_mental_arithmetic_to_exercise_whitelist.sql` | Mental aritmetik allowlist girişi. | History'de yok; slug yok. | Parça Dedektifi dağıtımı için zorunlu değil; ayrı değişiklik olarak ele al. |
| `20261217140000_harden_public_schema_access.sql` | PUBLIC/anon tablo, sequence, function izinlerini ve politikalarını daraltır; RLS/default privileges etkiler. | History'de yok; prod'da 12 tabloya 84 doğrudan anon izni ve 7 tabloda 32 anon policy bulundu. | Tek başına uygulama. Eski istemciler/API bağımlılıkları taşınıp smoke test edilmeden uygulama. Geniş kapsam nedeniyle kontrollü parçalara ayırmayı değerlendir. |
| `20261217150000_create_question_library.sql` | `question_library` oluşturur; `text_library(id)` FK ve soru alanları. | History'de yok; tablo production'da zaten var ve migration testindeki 9 sütun/PK/FK varsayımlarıyla eşleşiyor. | Uygulamadan önce drift çözümü: prod tabloyu koru, migration `IF NOT EXISTS` olsa bile farklı constraint/index/policy ayrıntılarını karşılaştır. `repair` kullanma. |

Question-library üretim tablosu: `id uuid PK default gen_random_uuid()`, `text_id uuid NULL REFERENCES text_library(id) ON DELETE CASCADE`, `question text NOT NULL`, `options jsonb NOT NULL DEFAULT []`, `correct_answer text NOT NULL`, `explanation text NULL`, `is_active boolean NOT NULL DEFAULT true`, `created_at/updated_at timestamptz NOT NULL DEFAULT now()`. Üretimde PK index, RLS açık (FORCE kapalı) ve dört anon CRUD policy/grant gözlendi. Migration geçmişi kaydı yok; manuel veya migration dışı oluşturulmuş olabilir. Katalog benzerliği, migration'ın güvenle tekrar uygulanabileceğini tek başına kanıtlamaz.

## Anonim erişim, modül bağımlılıkları ve geriye uyumluluk

Üretim salt okunur katalog taramasında `courses`, `daily_assignment_items`, `daily_assignments`, `exercise_results`, `lessons`, `measurements`, `question_library`, `reading_tests`, `reports`, `schedules`, `students`, `text_library` tablolarında toplam 84 doğrudan anon tablo izni (12×7) bulundu. `exercise_results`, `lessons`, `question_library`, `reading_tests`, `schedules`, `students`, `text_library` tablolarında 32 anon policy (4'er policy, `text_library` üzerinde iki CRUD policy seti) bulundu; CRUD policy koşulları geniş/açık. Bu tespit erişilebilirlik kapsamıdır; satır verisi incelenmedi.

Kod envanterinde öğrencinin, öğretmenin ve yöneticinin ana veri işlemleri HTTP-only imzalı uygulama oturumunu doğrulayan sunucu rotaları ve service-role repository istemcisi üzerinden gidiyor. Service-role anahtarı istemci paketine verilmemeli. `src/lib/supabase/client.ts` tarayıcı kullanımı `.from(table)` yerine oyun odalarında Realtime broadcast kanalına odaklıdır. Bu, harici/önbelleklenmiş eski istemcilerin bulunmadığını veya Realtime yetkisinin doğru olduğunu kanıtlamaz. İstemci tablosu bağımlılıkları arasında öğrenci paneli, yönetici/öğretmen panelleri, okuma testleri, içerik kütüphanesi, ödevler, sonuç/raporlar, programlar ve oyun modülleri vardır. Gerçek production müşteri kodları ve dağıtılmış eski bundle'lar denetlenmedi.

Güvenlik migration'ı anon ve PUBLIC erişimini geniş ölçekte kaldırıyor; PostgREST doğrudan anon kullanan eski bundle'lar, dış entegrasyonlar ve RPC execute çağrıları kesilebilir. Realtime broadcast kanalları tablo izinlerinden ayrı değerlendirilmelidir; bu incelemede Postgres Changes değil broadcast kullanımı bulundu, ancak canlı kanal yetkileri ayrıca smoke test edilmelidir. Öğrenci/öğretmen oturum modeli bu migration'da değiştirilmemeli.

Rollback companion `supabase/rollback/20261217140000_harden_public_schema_access_rollback.sql` öğrenci ve sonuç tablolarında anon erişimini yeniden açmıyor; yalnızca içerik tablolarında anon SELECT'i geri alıyor. Buna rağmen security migration'ının geniş kapsamlı değişiklikleri tablo/işlev bazında geri alma prosedürüyle önceden prova edilmelidir. Rollback anonim öğrenci verisi erişimini hiçbir koşulda geri getirmemeli.

## Yerel Docker/Supabase doğrulaması

- Docker Engine `desktop-linux` erişimi elevated Docker API çağrısında doğrulandı; CLI süreç PATH'inde Docker ikili klasörüyle çalıştı. Docker Desktop/WSL kurulumu değiştirilmedi.
- Ayrı `stage8-parca-migration-qa` stack ve yeni `supabase_db_stage8-parca-migration-qa` volume kullanıldı. Mevcut RC volume `supabase_db_parca-dedektifi-release-candidate` değiştirilmedi.
- Yalnız sentetik şema kullanıldı; öğrenci ve içerik satırı seed edilmedi. Gerçek migration'lar `20261217140000` ve `20261217150000`, sentetik başlangıç şeması üzerinde çalıştırıldı.
- Yerelde güvenlik migration'ı sonrası anon policy sayısı sıfır; anon öğrenci SELECT'i, sonuç INSERT'i ve metin SELECT'i reddedildi. Service-role ile question-library select/insert çalıştı.
- Gerçek üretim question-library katalog yapısı sentetik DB'de doğrulandı; dokuz sütun/PK/FK uyumlu.
- Rollback SQL'i Postgres üzerinden çalıştırıldı. Sonuç: öğrenci/sonuç erişimi kapalı ve RLS açık kaldı; yalnız metin/soru içeriği SELECT erişimi geri geldi, question INSERT kapalı kaldı.
- CLI `supabase stop` telemetry yazma izni nedeniyle çalışmadı. İzole DB konteyneri `docker stop` ile durduruldu. Test volume ve Docker imajları korundu. RC stack konteynerleri zaten durdurulmuş durumdaydı.
- Bu test, production'ın tüm 52 migration'ından oluşan bir zincir değildir; çünkü uygulanmış 10 kaynak migration'ın SQL'i doğrulanamadı. Tam zincire ait yerel reset veya production dry-run yapılmadı.

## Önerilen dağıtım sırası ve geri alma

| Aşama | Ön koşul ve işlem | Doğrulama | Geri alma |
|---|---|---|---|
| 0. Kaynak/migration uzlaştırması | Dokuz paragraf SQL kaynağı ile arena migration kaynağını doğru sürümlerde elde et; üretim SQL'iyle hash/diff doğrula. `question_library` drift kaynağını bul. Hiçbir history repair yapma. | 52/52 history kaydı için sürüm, isim, kaynak commit/hash ve schema effect matrisi; production metadata diff. | Uygulama yok; kaynak/artefaktı geri almayı gerektirmez. |
| 1. Eklemeli şema | Doğrulanmış, geriye uyumlu yeni tablo/kolon/index/RPC'leri önce ekle; mevcut tabloyu drop/recreate etme. | Migration dry-run yalnız zincir düzeldikten sonra; yerel/izole migration, API smoke testleri. | Geriye uyumlu objeleri kod kullanmıyorsa kaldırmayı sonraki planlı migration'a bırak; veri kaybettiren ters işlem yapma. |
| 2. Güvenli sunucu API | Öğrenci/öğretmen/admin imzalı oturum ve kaynak sahipliği kontrollerini doğrula; service role yalnız sunucuda. | Negatif IDOR, rol ve expire/tamper testleri; modül bazlı integration smoke. | Kod deploy rollback; eklemeli şema uyumlu kalır. Eski istemci doğrudan anon okuma yapıyorsa henüz izin daraltma yok. |
| 3. İstemci uyumluluğu | İstemciler doğrudan tabloya değil doğrulanmış API'ye yönlendirilir; eski bundle/harici entegrasyon envanteri tamamlanır. | Öğrenci/öğretmen/admin login, ödevler, rapor, içerik, okuma, multiplayer ve Realtime broadcast smoke. | İstemci kodunu önceki uyumlu sürüme döndür; API ve eklemeli şema ayakta kalır. Anon öğrenci erişimi geri açılmaz. |
| 4. Erişim daraltma | Yalnız tüm istemci bağımlılıkları taşındıktan sonra; migration tablolar/function/grant bazında bölünmüş ve onaylanmış olmalı. | Anon CRUD ve RPC reddi; yetkili akışların tamamı; RLS owner/teacher scope; audit log. | Önceden prova edilmiş dar kapsamlı policy/grant geri yükleme. Öğrenci/sonuç anon erişimi asla geri açılmaz; gerekirse server API rollback/forward-fix kullan. |

Her üretim adımından önce doğrulanmış yedek/snapshot, değişiklik penceresi, uygulama sonrası karşılaştırmalı catalog ve API smoke kriteri gereklidir. �?u an kaynak ve istemci uyumluluğu kanıtları eksik olduğundan bu bir uygulama planıdır, çalıştırma talimatı değildir.

## Son doğrulamalar (bu Aşama 8 oturumu)

- Tam proje testi: **1911/1911 geçti**, 0 başarısız, 0 atlandı.
- İçerik kütüphanesi / okuma metni hedefli testleri: **19/19 geçti**.
- TypeScript `tsc --noEmit`: geçti.
- Lint: çalıştırıldı; bu rapor hazırlanırken proses sonucu ayrıca toplanmalı.
- Production build: çalıştırıldı; bu rapor hazırlanırken proses sonucu ayrıca toplanmalı. Başlangıçta Next.js repo üst dizinindeki ve worktree'deki iki `package-lock.json` nedeniyle workspace root uyarısı verdi. Kilit dosyaları değiştirilmedi; build root'u `C:\projeler\idilegitimplatformu` seçti.
- Yerel migration/security/rollback: sentetik izole DB'de yukarıdaki kontroller geçti.
- Playwright gameplay suite: Aşama 8'de tekrar çalıştırılmadı; Aşama 7'nin 8/8 sonucu RC HEAD `4d8c94f` öncesindeki `9f19714` preview commit'indeydi, bu yüzden 4d8c94f için aynen atfedilemez. Bu aşamada yeni Preview üretimi istenmedi; mevcut deploy'u 4d8c94f olarak doğrulayan güncel dağıtım kanıtı edinilmedi.
- Üretim `db push --dry-run`: çalıştırılmadı; migration zinciri güvenle uzlaştırılmadı.

## Canlıya geçiş engelleri

1. Üretimde uygulanmış dokuz paragraf migration'ının doğru kaynak SQL'i bulunup sürüm bazında doğrulanmadı.
2. 42 ortak migration için uzak uygulanmış SQL gövdesi karşılaştırılamadı.
3. Production'da `question_library` mevcut olmasına rağmen migration history kaydı yok; drift ve constraint/policy sahipliği açıklığa kavuşmadı.
4. Eski veya harici doğrudan anon istemcilerin tamamen kaldırıldığı kanıtlanmadı. Anon izinleri kesmek, mevcut kullanıcı akışını etkileyebilir.
5. Güncel 4d8c94f Vercel preview durumu bu aşamada doğrulanmadı.

Bu nedenle RC yerel testlerde sağlıklı olsa da güvenli canlı uygulama sıralaması henüz onaya sunulacak kadar kanıtlanmış değildir. Canlıya geçiş için kullanıcıdan açık onay alınmadan üretimde hiçbir işlem yapılmayacaktır.
