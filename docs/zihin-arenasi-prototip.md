# Zihin Arenası prototipi

## Başlangıç kaydı

`git fetch origin main` sonrasında feature dalı için `218f445` seçildi. Bu commit Hafıza Yarışı'nın 7 oyunculu arayüz ve API düzeltmesini içeriyor. Ayrı worktree, mevcut `main` çalışma ağacındaki yerel değişiklikleri devralmıyor.

Önceki analizde eşleşen canlı Supabase projesinde salt okunur olarak incelenen `start_memory_race_game_v1` fonksiyonu 7 aktif oyuncuya izin veriyordu. Depodaki `supabase/migrations/20260812150000_create_memory_race_games.sql` ve `tests/memory-race-multiplayer-phase1.test.mjs` 4 sınırını içeriyor. Temiz migration kurulumundan alınan test sonucu canlıdaki yedi oyunculu davranışın kanıtı olarak kullanılamaz. Bu prototip için canlı veritabanına bağlanma veya migration gerekmez.

## Yerel kullanım

```powershell
npm ci
npm run dev -- --hostname 127.0.0.1 --port 3107
```

[Zihin Arenası önizlemesi](http://127.0.0.1:3107/preview/zihin-arenasi)

Harita geometrisi ve kelime havuzu `src/lib/zihin-arenasi/` altında. `visuals.ts` geçici Phaser çizimlerini merkezi olarak barındırıyor. Üsler, çarpışma alanları ve araç rotaları aynı harita tanımını kullanıyor. Nihai sprite atlasları ve harita çizimleri bu katmana bağlanabilir.

```powershell
node --experimental-loader ./tests/ts-alias-loader.mjs --test tests/zihin-arenasi.test.mjs
```

Tüm Next.js uygulamasını derlerken mevcut haftalık program sayfası Supabase değişkenlerini bekler. Arena’nın yerel derlemesini canlı sisteme bağlamadan doğrulamak için ayrı bir PowerShell oturumunda aşağıdaki değerler kullanılabilir.

```powershell
$env:NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9'
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-build-placeholder'
npm.cmd run build
```

## Aşama 2 · Yerel çok oyunculu test

Node.js 22.18 veya daha yeni bir sürümle worktree içinde iki terminal aç. İlkinde oyun sunucusunu, ikincisinde Next.js geliştirme sunucusunu çalıştır.

```powershell
npm.cmd ci
npm.cmd run dev:arena
```

```powershell
npm.cmd run dev -- --hostname 127.0.0.1 --port 3107
```

Yerel Next.js ortamında `ARENA_ENABLED=true` ayarla. [Önizleme](http://127.0.0.1:3107/preview/zihin-arenasi) adresinde **Çok oyunculu test** seçeneğini aç. İlk sekmede kapasiteyi 6 seçip bir oda oluştur. Adresi beş ayrı yeni sekmeye yapıştır ve her sekmede oyuncu adı ile altı haneli oda kodunu gir. Tüm oyuncular **Hazırım** dedikten sonra oda sahibi maçı başlatır. Başka bir sekmeyi çoğaltmak yerine yeni bir sekme aç. Çoğaltılan bir sekme aynı yerel oturum kimliğini taşıyabilir.

Her oyuncunun üssünün yakınında kendisine ayrılan bir hedef kartı ve diğer oyuncuların da taşıyabildiği bir kopya bulunur. Yarı saydam kartlar diğer oyunculara ayrılmıştır. Bağlantısı kopan oyuncunun koltuğu 30 saniye saklanır. Maç bitince **Odaya dön** seçeneği aynı odada rövanşı hazırlar.

Colyseus yalnızca `127.0.0.1:3217` üzerinde dinler. Tarayıcı lobisi Next.js geliştirme modunda etkin. `npm run build` ile alınan üretim derlemesinde geliştirme önizlemesi 404 döndürür.

```powershell
node --experimental-loader ./tests/ts-alias-loader.mjs --test tests/zihin-arenasi.test.mjs tests/zihin-arenasi-network.test.mjs
node services/zihin-arenasi/smoke.mjs
```

İkinci komut geçici bir yerel sunucuda iki ve altı istemciyi çalıştırır. 60 saniyelik maçı tamamlayıp döngü süresini, WebSocket uygulama yükünü ve gidiş-dönüş gecikmesini yazdırır.

## Aşama 3 · Eğitsel modlar

Tek oyunculu başlangıç ekranında veya çok oyunculu oda oluştururken mod ve zorluk seçilir. Rövanş aynı oda ayarlarıyla açılır.

| Mod | Kolay | Orta | Zor |
| --- | --- | --- | --- |
| Hedef Kelime | Daha az benzer çeldirici | Standart çeldirici dengesi | Daha fazla benzer çeldirici |
| Hafıza Avı | 3 kelime, 10 sn | 5 kelime, 8 sn | 7 kelime, 6 sn |
| Sıralı Hafıza | 3 kelime, 10 sn | 4 kelime, 8 sn | 6 kelime, 6 sn |
| Dikkat Tuzağı | 3 karakter | 4 karakter | 6 karakter |

Hafıza modlarında 20 ortak kartın 16'sı görev havuzunda, 4'ü değişen çeldiricilerdir. Görev gösterimi oyuncunun kendi üssünde başlar. Gösterim sırasında ilgili oyuncunun hareketi ve çarpışmaları durur. Diğer oyuncular ve maç saati devam eder. Yeniden bağlanıldığında görev ilerlemesi korunur, gösterim süresi ortak maç saati üzerinden hesaplanır. Görünür harita kartları ortak veridir. Görev listesi yalnızca sahibine ve gösterim süresince gönderilir. Teslim ve puan kurallarını sunucu doğrular.

```powershell
node --experimental-loader ./tests/ts-alias-loader.mjs --test tests/zihin-arenasi-modes.test.mjs
node services/zihin-arenasi/smoke.mjs --modes
```

## Aşama 4 · Platform entegrasyonu

- Öğretmen paneli `/ogretmen/idil-panel/zihin-arenasi`. Oda sahibi kodu, katılımı, hazır olmayı ve maç geçmişini yönetir.
- Öğrenci paneli `/ogrenci/zihin-arenasi`. Tek başına oyun ve oda koduyla katılım sunar. Öğrenci adı platform hesabından alınır.
- Öğretmen, altı öğrenci koltuğuna ek olarak salt okunur izleyici bağlanır. Tam ekran tüm haritayı gösterir.

Yetkili yerel test için Next.js ve oyun servisine aynı `.env.local` değerlerini ver. Ayrılmış yerel fixture hesaplarında `ARENA_ENABLED=true` ve `ARENA_ACCESS=all` kullanabilirsin. `ARENA_SERVICE_SECRET` ve `ARENA_TICKET_SECRET` birbirinden bağımsız ve en az 32 karakter olmalı. Supabase URL ve sunucu anahtarını yalnızca izole test projesine veya yerel Supabase'e yönlendir. [Arena migration dosyasını](../supabase/migrations/20261126173247_create_zihin_arena_platform.sql) bu test veritabanında çalıştır. Gerçek öğrenci ve öğretmen oturumu gerektiren ekranlar için test hesapları oluştur.

```powershell
npm.cmd run dev:arena
npm.cmd run dev -- --hostname 127.0.0.1 --port 3107
```

Örnek adresler ve anahtar alanları `.env.example` içinde. `ARENA_APP_URL` Next.js adresi. `ARENA_GAME_INTERNAL_URL` Next.js'ten oyun servisine yönetim adresi. `ARENA_GAME_PUBLIC_URL` oyuncuların tarayıcılarından ulaşılan oyun servisi adresi. Yerel adres dışında HTTPS kullanılır. `ARENA_ENABLE_ANONYMOUS=0` yerel anonim sunucu lobisini kapatır. Üretim modunda anonim oda türü kayıtlı değildir.

45 saniyelik bilet maç ve oyuncu kimliğiyle birlikte role ve koltuğa bağlıdır. Bilet yalnızca yetkilendirme başlığında gider. Oyun servisi kullanımdan önce Next.js üzerinden maç ve üyelik durumunu kontrol eder. Yeni bağlantıda platform oturumu tekrar doğrulanır. Maç skorları oyun servisinden gelir ve SQL işlemi bir maçın sonucunu tek kez yazar. İptal edilen maçlar başarı tablosuna yazılmaz. Tek başına oynanan yerel oturumlar maç sonuç tablosuna yazılmaz.

İzole veritabanı ve WebSocket kontrolleri aşağıdaki komutlarla tekrarlanabilir.

```powershell
npm.cmd install --prefix out/arena-sql --no-save --no-package-lock @electric-sql/pglite
node services/zihin-arenasi/platform-db-smoke.mjs
npm.cmd run build:arena
node --experimental-loader ./tests/ts-alias-loader.mjs services/zihin-arenasi/platform-socket-smoke.mjs
```

Yönetici oda sahipliği mevcut öğretmen oturumuna bağlıdır.

## Aşama 5 · Güvenilirlik ve üretim hazırlığı

- Oda açılmadan önce maç kimliği kalıcı dizine yazılır. Maç bitince skorlar geçici dosyaya yazılıp diske eşitlenir, dosya atomik olarak değiştirilir ve Linux'ta dizin de diske eşitlenir. Oyun, tamamlanmış kareyi bu işlemden sonra yayımlar.
- Geçici hatalarda gönderim artan aralıkla sürer (1 saniye ile 5 dakika). Yalnızca terminal veritabanı yanıtından sonra dosya silinir. Yanıt ağda kaybolsa da mevcut SQL işlemi maç kimliğiyle aynı sonucu tekrar yazmadan doğrular. Hatalar maç kimliği ve deneme numarasıyla kaydedilir. Biriken işleri yetkili GET /arena-metrics uç noktasındaki pendingResults ile takip et. Sürekli 4xx görürsen nedenini araştır ve kayıtları koru.
- Yeniden başlatma diske yazılmış skorları yeniden gönderir, önceki sürecin etkin kayıtlarını iptal olarak işler. Disk arızası, volume kaybı veya fsync öncesi ani kapanma sonucu kaybettirebilir. Fsync tamamlanmadan başarı duyurulmaz. Aktif oyunun bellekteki durumu süreç yeniden başladığında geri yüklenmez.
- GET /health süreç canlılığını, GET /ready ise yeni maç alabilme durumunu gösterir. Hazırlık denetimi Supabase'in anlık durumuna bağlı değildir. Kapanış sinyalinde yeni maç girişi kapanır, çalışan maçlara yapılandırılan süre tanınır ve süreyi aşanlar iptal olarak diske yazılır.
- Hazır odada 45 saniye içinde iki öğrenci bağlanmazsa maç iptal edilir. Oyun sırasında tüm öğrenciler koparsa 60 saniyelik dönüş süresi sonunda oda kapanır. İzleyici süreyi uzatmaz. Tamamlanmış canlı oda en fazla 30 saniye daha görünür. Sonuç kaydı gecikirse tarayıcı bekleme bilgisi gösterir.

### Linux ortamı

Node.js 24 tabanlı Docker imajı, tek oyun süreci ve yazılabilir yerel kalıcı volume kullan. Volume'u konteyner değiştiğinde koru ve yedekle. Birden fazla süreci aynı volume veya maç havuzu üzerinde çalıştırma. Yeni sürümü başlatmadan önce eski sürecin kapanmasını bekle. Volume'u konteyner kullanıcısı node (UID 1000) yazabilmeli.

~~~sh
docker build -f services/zihin-arenasi/Dockerfile -t zihin-arenasi .
docker run --name zihin-arenasi --init --stop-timeout 30 \
  --env-file /secure/arena.env -p 127.0.0.1:3217:3217 \
  --mount source=zihin-arena-results,target=/var/lib/zihin-arenasi zihin-arenasi
~~~

[Örnek yapılandırmadaki](../services/zihin-arenasi/production.env.example) ARENA_SERVICE_SECRET ve ARENA_TICKET_SECRET değerlerini Next.js ve oyun sunucusuna aynı şekilde ver. Anahtarlar birbirinden bağımsız olmalı. Supabase hizmet anahtarı yalnızca Next.js sunucusunda bulunur. ARENA_APP_URL tarayıcıya açık tek izinli platform origin'i ve geri çağrı adresidir. ARENA_GAME_PUBLIC_URL ile ARENA_GAME_INTERNAL_URL Next.js tarafındaki HTTPS oyun adresleridir. Proxy, WebSocket yükseltmelerini WSS üzerinden iletmeli, Origin başlığını korumalı ve /matchmake ile /arena-control için küçük istek gövdesi sınırları ve bağlantı hız limitleri uygulamalı. Yetkili metrikler ve yönetim çağrılarının erişimini proxy'de de sınırla. ARENA_SHUTDOWN_GRACE_MS değiştirilirse host kapanış süresini bu değerden en az 15 saniye uzun tut. Anonim test lobisi üretimde kapalıdır.

~~~powershell
npm.cmd run build:arena
npm.cmd run start:arena
node services/zihin-arenasi/platform-load.mjs
~~~

### Yerel kapasite ölçümü

Her oda 6 öğrenci ve 1 izleyiciyle 15 saniye ölçüldü. Öğrenciler saniyede 20 hareket girdisi gönderdi. Sunucu istemci başına saniyede yaklaşık 10 anlık görüntü gönderdi. CPU oyun sürecinin tek çekirdeğe oranı, RAM oyun sürecinin RSS değeri. RTT yerel gidiş-dönüş süresi. Bant genişliği TLS ve protokol ek yükü hariç WebSocket uygulama verisi.

| Oda | Bağlantı | CPU | RAM | Tick p95 / maks. | RTT p95 | Gönderme / alma |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 7 | %1,8 | 88,6 MiB | 1,23 / 2,72 ms | 0,76 ms | 2,25 / 0,022 Mbit/sn |
| 3 | 21 | %5,3 | 89,9 MiB | 4,74 / 31,65 ms | 13,24 ms | 6,81 / 0,064 Mbit/sn |
| 5 | 35 | %6,0 | 95,5 MiB | 2,70 / 33,46 ms | 6,23 ms | 11,25 / 0,108 Mbit/sn |

Beş oda için başlangıç tahmini 1 vCPU, oyun hizmetine 256 MiB RAM ve 15–20 Mbit/sn çıkış kapasitesi. Proxy de aynı makinedeyse 512 MiB toplam bellek ayır. Beş oda sürekli dolu kalırsa ölçülen uygulama trafiği saatte yaklaşık 5 GB çıkış verisi üretir. Gerçek Linux VPS üzerinde kaynak, volume performansı, TLS, uzun süreli çalışma ve uzak istemci gecikmesini tekrar ölç.

### Yayın öncesi

Docker imajını gerçek bir Linux ortamında derle ve volume'u koruyarak konteynerin yeniden oluşturulmasını dene. Test ortamında HTTPS/WSS, proxy sınırları, volume yedeğinden dönüş, Supabase kesintisi ve öğretmen/öğrenci hesaplarıyla prova yap. Üretim Supabase için Aşama 4 migration onayı gerekir. Aşama 5 mevcut şemayı kullanır.

Tam test paketi Aşama 5'te 2.199 testin 2.186'sında, 218f445 commit'inin değiştirilmemiş kopyasında ise 2.168 testin 2.155'inde başarılı oldu. 13 hata tabanla aynı dosya ve test konumlarında görülür. Bunlardan biri Hafıza Yarışı'nın eski 2–4 oyuncu aralığını bekler. Mevcut 7 oyunculu davranış Aşama 5'te korundu.

## Aşama 8 · Kontrollü yayın

[Production yayın ve geri dönüş planı](zihin-arenasi-yayin.md) erişim bayrağını, pilot kapsamını, şema denetimini ve onay sonrası işlem sırasını içerir.
