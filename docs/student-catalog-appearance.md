# Öğrenci katalog görünümü

Klasik, Dinamik, Modern ve Keşif seçenekleri `/ogrenci` ve `/egzersizler` sayfalarının sağ üstündeki görünüm seçicisindedir. Küçük ekranda Klasik'in mevcut mobil başlığının hemen altında gösterilir. İlk kullanımda Klasik seçilir. Görünüm tercihi `idil-student-catalog-appearance-v1:<studentId>` anahtarında tutulur; öğrenci kimliği mevcut sunucu oturum doğrulamasından gelir. Oturum kimliği olmayan ziyaretçinin tercihi yalnızca o sayfa açıkken yaşar. Eski prototip tercihleri aktarılmaz.

Yeni görünümlerin küçük ekran başlığındaki öğrenci menüsünden eğitim programı, sonuçlar, profil ve diğer mevcut öğrenci bağlantıları açılır. Zihin Arenası bağlantısı sunucunun mevcut erişim politikası izin verdiğinde sunulur.

Renk modu, vurgu rengi ve hero tema anahtarlarına görünüm sistemi yazmaz. Klasik'e dönmek mevcut paneli ve kendi tema motorunu tekrar açar. İki ayrı tema sistemi birleştirilmemiştir.

## Katalog ve erişim

Tüm yeni görünümler mevcut `buildPreviewExerciseGroups(paragraphExercisesEnabled)` çıktısını kullanır. Kategoriler, çalışma başlıkları, açıklamalar ve rotalar prototipten aktarılmaz. Askıya alınan çalışmalar mevcut katalog kuralıyla gizlenmeye devam eder. Paragraf kategorisi yalnızca sunucunun mevcut erişim kontrolü izin verdiğinde eklenir. Bağlantılar değişmeden Next Link ile açılır; oyun ön yüklemesi kapalıdır.

## Görsel uygulama

Onaylanan V3'ün üç ayrı yerleşimi React bileşenlerine taşındı. V3 CSS'i bileşen alanına kapsüllendi; klasik veya diğer panellere genel stil uygulanmaz. Her görünüm ve Klasik ayrı dinamik import ile yüklenir. Kayıtlı tercih okunmadan bir görünüm monte edilmez. Yalnızca aktif kategorinin kapakları DOM'a eklenir. Önceden optimize edilmiş yerel WebP'ler doğrudan sunulur; gerçek zamanlı 3D veya harici görsel servisi yoktur.

V3'teki 32 kapak ve şeffaf kategori objeleri/adaları kaynak olarak korunur. Güncel kataloğun V3'te yer almayan çalışmaları için projenin mevcut yerel WebP illüstrasyonlarından ayrı dosyalar eşleştirildi. Paragraf Kanyonu, kullanıcının sağladığı keşif referansındaki ada bölümünden yerel arka plan kaldırma ile hazırlandı. `visuals.ts` yalnızca slug → kapak eşlemesidir; katalog veya erişim kaynağı değildir. İzinli her çalışmanın farklı bir kapak dosyası olması hedefli testle korunur.

## Kontroller

```powershell
node --experimental-loader ./tests/ts-alias-loader.mjs --test tests/student-catalog-appearance.test.mjs tests/parca-dedektifi-student-catalog.test.mjs tests/paragraph-access-control.test.mjs
node node_modules/eslint/bin/eslint.js .
node node_modules/typescript/bin/tsc --noEmit
node node_modules/next/dist/bin/next build
node --experimental-loader ./tests/ts-alias-loader.mjs tests/student-catalog-appearance-browser.mjs
```

Tarayıcı testi üretim build'ini yalnızca localhost üzerinde başlatır. Sunucu bağımlılığı gerçek Supabase yerine yerel HTTP fixture'ıdır; sadece GET kabul eder. Oturumlar test sürecinin rastgele yerel anahtarıyla mevcut uygulama işlevinden üretilir. Gerçek veri, hesap veya veritabanı kullanılmaz. Tarayıcı testi dört görünümün kategori rotalarını, öğrenci tercih ayrımını, sayfa değişimi sonrası tercihi, Paragraf erişimini, mevcut altı hero temasını, açık/koyu modu, vurgu renklerini ve 1600/820/390 px yerleşimleri kontrol eder. Görüntü çıktıları çalışma ağacı dışındaki `output/student-catalog-appearance` klasöründedir.

Bu dal API, SQL, migration, oturum doğrulama, veritabanı, oyun motoru veya öğretmen/yönetici paneli değişikliği içermez. Dağıtım hedefi yalnızca Vercel Preview'dır; main ve production kapsam dışıdır.
