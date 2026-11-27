# Zihin Arenası kontrollü yayın planı

## Birleştirme ve production karşılaştırması

Güncel GitHub origin/main ve Vercel production deployment aynı 218f445 commit'inde. Feature worktree'nin tabanı da bu commit. Arena değişiklikleri henüz çalışma ağacında. Uzak main ile taban arasında birleştirme çakışması görünmüyor. Paylaşılan risk alanları paket kilidi, öğretmen kabuğu ve öğrenci paneli. Ayrı ana worktree'de yerel değişiklikler var ve bu çalışmaya dahil edilmedi.

Onaydan sonra feature worktree'de yalnızca Arena ve ilgili panel dosyalarını gözden geçirip seçerek commit et. Temiz bir entegrasyon worktree'sinde yeniden fetch et, güncel origin/main tabanında bu commit'leri prova et ve değişiklik listesini gözden geçir. Gerekirse ortak dosyaları orada birleştir. Hafıza Yarışı'nın 7 kişilik regresyonunu ve kapalı Arena davranışını doğrula. Production branch birleştirmesinin otomatik Vercel yayını başlatabildiğini hesaba kat ve bu adımı yayın onayından sonra yap.

## Supabase

Salt okunur katalog denetimi mevcut Supabase projesinde PostgreSQL 17.6, public.students üzerinde UUID birincil anahtar, gerekli erişim alanları ve service_role için SELECT, public USAGE ve BYPASSRLS doğruladı. Arena tabloları, fonksiyonları ve 20261126173247 sürümü production kataloğunda bulunmuyor. Mevcut memory_race_games tablosu ve 7 oyuncu sınırını içeren start_memory_race_game_v1 fonksiyonu mevcut.

[20261126173247 migration](../supabase/migrations/20261126173247_create_zihin_arena_platform.sql) yalnızca dört Arena tablosu, indeksleri ve beş Arena RPC'si oluşturur. Tablolarda FORCE RLS vardır. Tarayıcı rolleri için tablo erişimi ve RPC EXECUTE kaldırılmıştır. Yalnızca service_role gerekli haklara sahiptir. İki Arena tablosu public.students.id alanına dış anahtarla bağlanır. Öğrenci silinirse ilişkili Arena satırları da silinir. Mevcut öğrenci, öğretmen, egzersiz ve Hafıza Yarışı kayıtları migration sırasında güncellenmez.

27 Kasım 2026 karşılaştırmasında, `origin/main` üzerindeki 55 sürüm ile canlıdaki 51 sürüm arasında aynı sürüm numarasını taşıyan 42 kayıt bulundu. Bunların SQL parmak izleri, yorum, boşluk ve noktalı virgül farkları çıkarıldığında eşleşti. Aynı karşılaştırma yöntemiyle aşağıdaki farklı sürüm numaraları eşleştirildi.

| Repo sürümü | Canlı sürüm | SQL karşılaştırması |
| --- | --- | --- |
| 20260914100000 | 20260913214059 | Eşleşti |
| 20260914120000 | 20260914171715 | Farklı |
| 20260914183000 | 20260914175140 | Eşleşti |
| 20260915100000 | 20260914231338 | Eşleşti |
| 20260915120000 | 20260915220332 | Eşleşti |
| 20260920100000 | 20260920114155 | Eşleşti |
| 20260921120000 | 20260920233950 | Eşleşti |
| 20260921150000 | 20260921113017 | Eşleşti |
| 20260922100000 | 20260921173837 | Farklı |

`20260813120000`, `20260813130000`, `20260918100000` ve `20260918110000` için canlıda karşılık gelen geçmiş kaydı yok. Canlıda paragraf sınavı tabloları mevcut. Hafıza Yarışı’nın geçmişte kayıtlı SQL’i 4 sınırı içerirken etkin canlı RPC 7 sınırını uyguluyor. Arena ön ve son kontrolleri etkin RPC’nin tanımını karşılaştırır.

### Yedekleme ve geri yükleme

Supabase kuruluş planı Free. Bu planda yönetilen günlük yedek ve PITR yerine ücretsiz mantıksal dışa aktarma kullanılır. Veritabanı rolüyle doğrudan ya da session pooler üzerinden TLS bağlantısı kur. Şema, veri, özel roller ve `supabase_migrations` geçmişini Git dışında, erişim kısıtlı ve şifreli depoda sakla. Araç hataları SQL veya satır içerebildiğinden çıktı dosyalarını da aynı korumalı alanda tut. Storage nesneleri veritabanı arşivi kapsamı dışındadır. [Supabase yedekleme rehberi](https://supabase.com/docs/guides/platform/backups) · [CLI ile yedekleme ve geri yükleme](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

Yedeğin SHA-256 özetini ve arşiv envanterini doğrula. Yedeği ayrı, dış erişimi kapalı bir PostgreSQL 17/Supabase hedefine geri yükle. Şema, roller, migration geçmişi ve kritik tablo satır sayısı kontrollerini öğrenci kaydı yazdırmadan yap. Bu hedefte aşağıdaki Arena işlem sırasını prova et. Aşama 9A’da PGlite 19.0 üzerinde sentetik arşiv ve Arena SQL provası tamamlandı. Canlı yedeğin alınması ve PostgreSQL 17 üzerinde geri yüklenmesi, yetkili veritabanı bağlantısı ve izole hedef hazır olana kadar yayın engelidir.

### Tek migration işlemi

1. Ayrı production migration onayını, doğrulanmış güncel yedeği ve izole geri yükleme sonucunu kayda al. Hedef proje ref’ini production yapılandırmasının ref’i ile karşılaştır. Arena kapalıyken, öğrenci işlemlerinin düşük olduğu bir zaman seç. Kısa kilit zaman aşımı öğrenci tablosuna eklenen dış anahtarlar için beklemeyi sınırlar.
2. Entegrasyon worktree’sinin kökünde, onaylanan commit’te çalış. PostgreSQL 17 istemcisinin TLS bağlantısını güvenli bir servis tanımı ve parola dosyasıyla kur. Bağlantı bilgilerini komut satırına yazma. Aşağıdaki komutta `idil-production` bu yerel servis tanımının adıdır.

   ```sh
   psql -X --dbname="service=idil-production" --single-transaction --set=ON_ERROR_STOP=1 \
     --file=ops/idil-games/arena-db-preflight.sql \
     --file=supabase/migrations/20261126173247_create_zihin_arena_platform.sql \
     --file=ops/idil-games/arena-db-verify.sql
   ```

3. Ön kontrol Arena nesne çakışmalarını, öğrenci UUID anahtarını, servis rolünü ve 7 oyuncu sınırını denetler. Son kontrol dört tablo, zorunlu RLS, sıfır tarayıcı politikası, ACL, 12 indeks, iki öğrenci FK’si ve beş RPC’yi denetler. Başarılı çıkış ve `COMMIT` görüldüğünde SQL dosyasının SHA-256 özetini ve uygulama zamanını yayın kaydına yaz. Bu işlem `supabase_migrations.schema_migrations` içeriğini bire bir korur. Arena sürümünün Supabase geçmişine kaydı gerekiyorsa bunu ayrı karar olarak ele al.
4. Bir hata veya kilit zaman aşımı olursa işlemin geri alındığını ve Arena nesnelerinin yokluğunu yeni bir salt okunur bağlantıda doğrula. Bağlantı `COMMIT` sırasında kesilirse yeniden çalıştırmadan önce katalogdan sonucu belirle. Başarılı commit sonrasında uygulama geri dönüşü için Arena’yı kapalı tut veya kapalı sürüme dön ve Arena tablolarını koru. Arena verisi veya sonuç kuyruğu oluştuysa bunları korumalı depoya al. Tablo kaldırma ve production geri yükleme ayrı onay gerektirir.

## Ayarlar ve pilot

| Değişken | Yer | Kullanım |
| --- | --- | --- |
| ARENA_ENABLED | Vercel sunucu | Varsayılan kapalı. Yalnızca true açar. |
| ARENA_ACCESS | Vercel sunucu | pilot varsayılandır. all geniş erişimi açıkça seçer. |
| ARENA_PILOT_TEACHER_USERNAME | Vercel sunucu | Mevcut ADMIN_USERNAME ile aynı olmalı. |
| ARENA_PILOT_STUDENT_IDS | Vercel sunucu | Virgülle ayrılmış öğrenci UUID'leri. Boş veya geçersiz liste öğrenci erişimini kapatır. |
| ARENA_GAME_PUBLIC_URL | Vercel sunucu | https://arena.idilegitim.com. Bilet yanıtında URL olarak döndürülür. |
| ARENA_GAME_INTERNAL_URL | Vercel sunucu | https://arena.idilegitim.com. Sunucu yönetim çağrılarının hedefi. |
| ARENA_SERVICE_SECRET | Vercel sunucu ve Hetzner | Sunucular arası Bearer anahtarı. |
| ARENA_TICKET_SECRET | Vercel sunucu ve Hetzner | Kısa ömürlü bilet imzalama anahtarı. |
| ARENA_APP_URL | Hetzner Arena | https://panel.idilegitim.com. Callback adresi ve izinli tarayıcı origin'i. |
| ARENA_ENABLE_ANONYMOUS | Hetzner Arena | 0. NODE_ENV=production zaten anonim odayı kapatır. |
| ARENA_HOST | Hetzner Caddy | arena.idilegitim.com. |

Mevcut Supabase sunucu anahtarını yalnızca Vercel'de kullan. Vercel'de anahtarları Sensitive olarak işaretle. Her iki Arena anahtarı için ayrı ayrı güvenli rastgele 32 bayt üret. Onaylı gizli bilgi yöneticisinden Vercel'e ve Hetzner'deki root erişimli 0600 dosyasına aynı değerleri aktar. Anahtarı terminal çıktısına, Git'e, NEXT_PUBLIC_ değişkenine veya URL'ye yazma. Production ve Preview için farklı anahtarlar ve farklı test hedefleri kullan. Preview varsayılan olarak kapalı. [Vercel ortam değişkenleri](https://vercel.com/docs/environment-variables)

Bu entegrasyon Arena’nın doğrudan adreslerini içerir. Öğrenci paneli, ortak menüler ve ana site `origin/main` içeriğiyle aynı kalır. Bayrak kapalıyken Arena sayfaları ve tarayıcı API'leri 404 döndürür, yeni Colyseus bağlantısı yetkilendirilmez. Güvenilir sunucular arası finalize callback'i önceden tamamlanmış sonuçları yazabilir. Açık oturumların bitmesini bekle veya acil durdurmada oyun servisini kontrollü kapat. Vercel ortam değişkeni değişiklikleri sonraki deployment'a uygulanır. Hızlı geri dönüş için önceki kapalı deployment'ı hazır tut.

Pilot öğretmen seçimi mevcut tek yetkili admin hesabına uygulanır. Platform öğretmenleri ayrı kimliklerle doğrulamaya başladığında çoklu öğretmen seçimi için kalıcı hesap kimliği gerekir. Öğrenciler mevcut doğrulanmış ve aktif oturumlarından alınan UUID ile değerlendirilir. Mevcut oyun odaları ve Hafıza Yarışı kendi erişim kurallarını kullanır.

## Hetzner ve kesin yayın sırası

Production Compose'ta mevcut Arena imajını ve base yapılandırmayı koru. Arena'ya host portu yayımlama. Oyun sonuçları idil-games_arena-results volume'unda kalır. Stage 7'nin sentetik sonuçlarını içeren volume'ları production'a bağlama. [Compose production ek dosyası](../ops/idil-games/compose.production.yaml) Stage 7'nin ACME sertifika volume'unu korur. Caddy'de yalnızca yetkili matchmaking, WebSocket yükseltmesi ve Bearer korumalı yönetim yolu vardır. Metrikleri ve fixture rotalarını public proxy'ye ekleme. Caddy'yi 80/443 üzerinden tek proje sahiplenmeli.

1. Yayın onayı al. Uzak main ve production deployment commit'ini yeniden doğrula. İzole şema ve birleşim provasını bitir.
2. Vercel geri dönüş deployment'ını, yedeği ve Hetzner volume isimlerini doğrula. Mevcut Caddy sertifika volume'unu yeniden kullanmadan önce gerçek adını denetle.
3. Yalnızca Arena migration'ını uygula ve katalog/ACL kontrollerini yap.
4. Onaylı, eş anahtarları güvenli şekilde yerleştir. Vercel production ayarlarını ARENA_ENABLED=false ile hazırla. Temiz entegrasyon commit'ini kapalı olarak yayınla.
5. Tek Caddy projesini koruyarak Aşama 7'nin pasif proxy'sinden production Compose'a geç. Arena portunu içeride tut. İç health/readiness, sertifika, WSS yükseltmesi, yanlış origin ve yetkisiz yönetim erişimini denetle.
6. Hetzner'de timedatectl ile NTP senkronizasyonunu doğrula. Yetkili pilotta Vercel çalışma anında imzalanan yeni biletin çıkarılma zamanı ile VPS saatini, yalnızca saat farkını kaydederek ölç. Birden fazla denemede mutlak farkı 5 saniyelik toleransın altında tut ve gecikmeye pay bırak. Bileti loglama ve toleransı genişletme.
7. Pilot listesini doğrula, ARENA_ENABLED=true ve ARENA_ACCESS=pilot ile ayrı bir onaylı deployment yap. Bir öğretmen, pilot öğrenciler ve pilot dışı hesapla görünürlük ve erişimi denetle. Maçı, yeniden bağlanmayı, sonuç yazımını ve kuyruğu doğrula.
8. Pilot verilerini değerlendir. Tüm hesaplara genişletmek için ayrı onay al veya kapalı sürüme dön.
