# V2 görsel revizyon raporu

Üç tema aynı Godot kamerasıyla yeniden tasarlandı. Kamera (0,35,-30), hedef (0,0,11), FOV 27°, yol genişliği 12 birim ve şerit çizimleri V1 ile aynıdır. Araç sprite dosyaları SHA-256 ile doğrulandı; araç ve kelime kartı yerleşim fonksiyonları değişmedi.

## Yeni modeller

26 ayrı Godot sahnesi models/ altında bulunur: 8 ağaç, 12 şehir binası, 6 Alp kulübesi. Bunlar özgün prosedürel model aileleridir; ortak parça ve materyalleri paylaşır. Her model previews/catalog/ altında ayrı render ve toplu katalogla gösterilir.

Ormana farklı taç silüetleri, mevsim renkleri, mantar ve çiçek kümeleri, yumuşak kayalar, yükseltiler, gölet, piknik masaları, çitler ve kulübeler eklendi. Şehirde kiremit çatılar, balkonlar, panjurlar, cam cephe, tenteli işletmeler, çiçekli bahçeler, kaldırımlar, iki lamba biçimi ve çeşmeler var. Kış ortamında kar örtülü renkli çatılar, sıcak pencereler, verandalar, yan kanatlar, çatı pencereleri, kardan adamlar, buz göleti ve köprüler kullanıldı.

## Performans

RTX 3060, Godot 4.7.2 Compatibility, 900×1200. Her tema ve kalite için 3 saniye ölçüldü. V1 ve V2 aynı kodla, ardışık ayrı süreçlerde ölçüldü. VSync kapalı (0), Engine.max_fps=0. Önceki yaklaşık 200 FPS değerleri sınırlıydı; yeni değerlerle doğrudan kıyaslanmamalı.

| Tema | V1 FPS | V2 FPS | Fark | V2 P95 ms | V2 süreç MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Orman yolu | 1142 | 1175 | +2.9% | 1.111 | 253.3 |
| Modern şehir | 1287 | 1225 | -4.8% | 1.011 | 257.2 |
| Karlı dağ | 1356 | 1312 | -3.3% | 1.008 | 258.6 |

Bu kısa masaüstü örnekleri cihaz garantisi değildir. Ormandaki küçük artış ölçüm değişkenliği içinde değerlendirilmeli. Mobil donanım testi yapılmadı. Yüksek FPS değerleri ekranın fiziksel yenileme hızını göstermez. Çizim çağrıları ve bellek ham verileri performance.json içindedir. Düşük kalite gölgeleri kapatır ve 3D çözünürlüğünü %75'e indirir; kart katmanı korunur.

## Doğrulama

Üç sahnenin çevre, dikey oyun ve geniş oyun renderları incelendi. Çatı yönleri ve kar örtüleri inceleme sonrasında düzeltildi. 3–6 şerit için toplam 12 yerleşim kontrolü geçti. Yol dışı üç boyutlu dekorun AABB kontrolünde yol içine taşma bulunmadı; bu kontrol yol/zemin amaçlı kutuları hariç tutar. Döngü mesafesi 144 birim: 0 ve 144 konumlarında üç tema için de renderlar piksel düzeyinde aynı çıktı. validation.json ayrıntıları içerir.

V1 kaynak proje ZIP olarak yedeklendi; eski renderlar previews/v1/ içinde korunur. Yeni sahne renderları 1600×1000, dikey görünüm 900×1200. Videolar 1200×750, 24 FPS ve 12 saniyelik tam çevre döngüsüdür.

## Entegrasyon durumu

Bağımsız prototip ve varlık üretimi yapıldı. Platform, oyun kayıtları ve Supabase değiştirilmedi. Merge, migration veya deployment yapılmadı. Kalıcı entegrasyon için kullanıcı onayı bekleniyor. WebP atlaslar Canvas 2D için aday çıktılardır; Godot .tscn modelleri 3D düzenlemeyi sürdürmek için sağlandı.
