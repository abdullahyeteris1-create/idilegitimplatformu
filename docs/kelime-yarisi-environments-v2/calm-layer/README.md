# Sakin ve sabit V2 çevresi

Üç temada da yolun her yanında iki sabit obje bulunur. Modeller yarış sırasında değiştirilmez, taşınmaz, büyütülmez veya küçültülmez. Orijinal WebP atlasları ve model oranları korunur. Zemin renkleri yumuşatılmıştır, sprite renkleri zeminle yalnızca ön render sırasında hafifçe harmanlanır.

Hareketli dekor listesi boş tutulur. Böylece eski yarış döngüsü çevre objeleri için ilerletme ve geri dönüş işlemi yapmaz. Objelerin aralıkları, gerçek alfa sınırları ve yolun dışındaki kullanılabilir alan yarış başında hesaplanır. Dar ekranlarda objeler yol genişliğine müdahale etmeden mevcut yan alana sığdırılır.

Zemin ve dört obje ayrı bir Canvas'a bir kez çizilir. Mevcut Canvas yarış döngüsü bu önbelleği tek drawImage çağrısıyla kullanır. Kare başına obje projeksiyonu, sıralama, çakışma taraması veya rastgele model seçimi yapılmaz. Önbellek yalnızca yeni yarışta veya ekran ölçüleri değişince yeniden hazırlanır. Ekran yönü veya boyutu değiştirildiğinde yeni ölçülere uyum için sabit yerleşim tekrar hesaplanır.

Tema hazırlığı açılış ekranında yapılabilir. Aktif yarışta, duraklatılmışken dahil, tema değiştirme talepleri mevcut temayı korur. Hazırlanan farklı tema yeni yarış başladığında görüntülenir. Yol çizgileri, kelimeler ve araçlar mevcut döngüyle hareket etmeye devam eder.

## Doğrulama

Çevre testi üç temada, 3–6 şeritte ve altı araç hızında objelerin aynı konum, boyut, model ve kimlikle kaldığını denetler. Hareketli dekor listesinin boş olması, tema kilidi, duraklatma, yeni yarışta tema kabulü, önbellek tekrar kullanımı, çakışma ve en-boy oranları kontrol edilir. Masaüstü, tablet ve telefon tarayıcı ekranları kullanılır. Fiziksel cihaz testi yapılmadı.

`screenshots/` üç temanın farklı ekran ölçülerini içerir. `videos/city.mp4`, `forest.mp4` ve `alpine.mp4` kısa yarış kayıtlarıdır. Kayıtlarda kesintisiz hareketi göstermek için test sayfasında kelimelerin yanlış cevap olarak sonuçlanması engellenmiştir. Ürün puanlama ve yarış kuralları değiştirilmemiştir.

Son sürümde 50 hedefli test geçti, başarısız test yok. `npm run typecheck` geçti. Yanlış cevap sarsıntısında sabit katmanın çizim dönüşümünün sıfır yatay/dikey ofsette kaldığı da denetlendi. Üç MP4 kaydının her biri yaklaşık 17 saniyedir.
