# Kelime Yarışı V2 çevre entegrasyonu

## İçerik

Godot kaynağındaki 12 bina, 8 ağaç ve 6 Alp kulübesi incelendi. Orijinal modeller, sahne ve çevre kaynakları `source/` altında korundu. Web oyununda seçili temanın şeffaf atlası mevcut Canvas 2D döngüsünde çiziliyor. Ayrı WebGL sahnesi veya yarış sırasında tekrarlanan ağ isteği eklenmedi. Temaya özgü objeler havuzlanıyor, cihaz kapasitesine göre yoğunluk 12, 18 veya 26 objeye ayarlanıyor.

Showroom seçiminde Şehir, Orman, Alp Kasabası ve Rastgele seçenekleri gerçek modellerden render edilen küçük önizlemeleriyle yer alıyor. Yarış görselleri `screenshots/`, kısa hareket kayıtları `videos/` altında.

## Performans

30 saniyelik yarış örnekleri, aynı Chromium emülatörü ve aynı 1366×768, 820×1180, 390×844 profilleriyle alındı. FPS değerleri saniyelik örneklerden; düşük FPS her 1 saniyelik penceredeki minimumdan; kare süresi p95 ölçümünden gelir. Heap değerleri Chromium JS heap ölçümüdür. Bunlar fiziksel cihaz ölçümü değildir. Daha düşük p95 daha iyidir.

| Profil | Ölçüm | Önce | Sonra | Fark |
| --- | --- | ---: | ---: | ---: |
| Masaüstü emülasyonu | Ortalama FPS | 12.8 | 13.7 | +0.9 |
|  | 1 sn en düşük FPS | 9 | 11 | +2 |
|  | p95 kare süresi | 85.2 ms | 75.6 ms | −9.6 ms |
|  | Heap tepe noktası | 19.75 MB | 20.00 MB | +0.25 MB |
|  | İlk açılış | 2339 ms | 2347 ms | +8 ms |
|  | Yarışa başlama | 1593 ms | 1257 ms | −336 ms |
|  | İndirilen veri | 9.76 MB | 10.02 MB | +0.26 MB |
| Tablet emülasyonu | Ortalama FPS | 10.4 | 10.9 | +0.5 |
|  | 1 sn en düşük FPS | 8 | 8 | 0 |
|  | p95 kare süresi | 105.2 ms | 95.3 ms | −9.9 ms |
|  | Heap tepe noktası | 19.93 MB | 19.89 MB | −0.04 MB |
|  | İlk açılış | 1430 ms | 1310 ms | −120 ms |
|  | Yarışa başlama | 894 ms | 930 ms | +36 ms |
|  | İndirilen veri | 9.76 MB | 10.02 MB | +0.26 MB |
| Telefon emülasyonu | Ortalama FPS | 21.7 | 23.0 | +1.3 |
|  | 1 sn en düşük FPS | 17 | 18 | +1 |
|  | p95 kare süresi | 50.2 ms | 45.2 ms | −5.0 ms |
|  | Heap tepe noktası | 19.89 MB | 19.98 MB | +0.09 MB |
|  | İlk açılış | 905 ms | 1010 ms | +105 ms |
|  | Yarışa başlama | 940 ms | 438 ms | −502 ms |
|  | İndirilen veri | 9.76 MB | 10.02 MB | +0.26 MB |

Önce/sonra ham ölçümleri `performance-before.json` ve `performance-after.json` içinde. İlk üç önizleme yaklaşık 83 KB, atlas olarak yalnızca seçilen tema yüklenir. Dolayısıyla toplam artış her profil için yaklaşık 255 KiB düzeyindedir. Uzun yarış ölçümünde örneklenen JS heap son değerleri tepe değerinden düşüktür; sürekli artış görülmedi. Fiziksel telefon ve tablet üzerinde doğrulama yapılmadı.

## Doğrulamalar ve sınırlama

- Kelime Yarışı hedef dosyaları: 49 test geçti, başarısız test yok.
- `npm run typecheck`: geçti.
- İzole yerel çalışma kopyasında `npm run build`, dış worktree'ye junction olan `node_modules` yolunu Turbopack dosya sistemi dışı saydığı için başlayamadı. Yerel `next build --webpack` denemesi, değiştirilmeyen `src/dikkat-dedektifi/dikkat-dedektifi.module.css:1` global selector saflık kuralına takıldı. İstenen kapsam gereği bu başka egzersiz dosyasına dokunulmadı.
- Vercel'in gerçek Preview build'i Next.js 16.2.10 Turbopack ile başarıyla tamamlandı. Preview URL'si `https://idilegitimplatformu-1yziv5vxw-idil-egitim.vercel.app` ve HTTP 200 döndürüyor. Production dağıtımı yapılmadı.
