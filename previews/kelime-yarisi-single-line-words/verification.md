# Kelime Yarışı tek satır kelime yerleşimi

Bu Preview revizyonu yol genişliğini şerit sayısına göre artırır, canvas ölçümüne göre aynı satırdaki iki kelime için ortak font/kutu ölçüsü seçer ve kelime satır bölme davranışını kaldırır. Oyun mekaniği ve kelime havuzu değişmedi.

## Doğrulama

`word-race-integration.test.mjs`, `word-race-responsive.test.mjs` ve `word-race-word-readability.test.mjs` birlikte çalıştırıldı: **14 test geçti**.

Görsel ölçüm testi mevcut kelime havuzundaki tüm kelime çiftlerini 3, 4, 5 ve 6 şeritli seviyelerde şu boyutlarda denetledi:

- Masaüstü: 1440 × 900
- Telefon: 390 × 844
- Tablet yatay: 1280 × 800
- Tablet dikey: 800 × 1280

Her kombinasyonda tek satır, kesilmeyen metin, eş font ve kutu ölçüsü, komşu şeritlerle çakışmama, perspektif büyümesi ve ekran içinde kalan sol/sağ kontroller doğrulandı.

## 5 ve 6 şerit ekran görüntüleri

Her ekran boyutu için `before-...png` ve `after-...png` dosyaları bulunur. Örnek adlar:

- `before-5-lanes-tablet-landscape-1280x800.png`
- `after-5-lanes-tablet-landscape-1280x800.png`
- `before-6-lanes-phone-390x844.png`
- `after-6-lanes-phone-390x844.png`

Kalan ekranlar da aynı adlandırma biçimini kullanır.
