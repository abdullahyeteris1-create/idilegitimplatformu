# V2 çevre yerleşimi düzeltmesi

Eski dekor güncellemesi obje geri dönüştürülürken tarafı ve yol uzaklığını yeniden rastgele seçiyordu. Bu davranış V2 objelerinin dünya tarafını koruyacak şekilde düzeltildi. Projeksiyon yol genişliği ve mevcut yOf fonksiyonunu birlikte kullanıyor. Oyuncu şeridi projeksiyon hesabına katılmıyor.

Atlaslardaki 26 orijinal modelin alfa sınırları bir kez ölçüldü. Çizimde şeffaf boşluklar kırpılıyor, en-boy oranı korunuyor. Binalar model bazında 1,85–2,15, Alp evleri 1,95–2,2 ölçeğinde. Ağaçlar 1,4–1,65 ile evlere göre dengelendi. Atlas dosyaları değiştirilmedi, yeni görsel indirme yükü yok.

Sol ve sağ yol kenarı ayrı, düzenli derinlik aralıklarıyla ve yarım aralık faz farkıyla oluşturuluyor. Düşük/orta/yüksek havuzlar 12/18/26 yerine 8/12/16 obje kullanıyor. Yerleşim sırasında hesaplanan model sınırları ve boşluk katsayısı saklanıyor. Ekrandaki çakışma kontrolü her tarafta yalnızca son kabul edilen dikdörtgeni kontrol ediyor. Yakın objeler öncelikli tutuluyor, kabul edilen objeler uzaktan yakına çiziliyor. Her karede yeni dikdörtgen veya obje üretilmiyor.

Şehirde sade kaldırım şeritleri, ormanda yeşil zemin, Alp temasında çimen rengi kullanıldı.

## Görsel dosyalar

`screenshots/` içindeki 24 PNG, üç temanın 3/4/5/6 şeritli yolunda önce ve sonra görüntülerini içerir. Aynı tarayıcı, 1280×800 ekran ve sabit rastgele sayı dizisi kullanıldı. Önce görüntüleri düzeltmeden önce kaydedilen gerçek HTML sürümünden üretildi.

`videos/city.mp4`, `forest.mp4` ve `alpine.mp4` yeni yerleşimde 18 saniyelik gerçek Canvas hareket kayıtlarıdır. Video kayıtlarında yarışı kesintisiz gözlemlemek için test sayfasında kelime kapılarının yanlış cevap olarak sonuçlanması engellendi. Ürün oyun mekaniği değiştirilmedi.

## Kontroller

Yeni tarayıcı testi üç tema, dört şerit sayısı ve altı araç hızının 72 kombinasyonunda toplam 64.800 güncelleme adımını kontrol eder. Doğru hızda z hareketi, sabit sağ/sol taraf, obje havuzu kimliği, geri dönüşte model kararlılığı, şerit değişiminden bağımsız projeksiyon, yol sınırlarına taşmama ve ekrandaki sprite çakışmaları doğrulanır. Fiziksel cihaz testi yapılmadı.

Son kod üzerinde mevcut 49 test ve yeni çevre yerleşimi testi birlikte çalıştırıldı. Toplam 50 test geçti, başarısız test yok. `npm run typecheck` geçti.
