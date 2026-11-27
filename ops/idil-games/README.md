# Ortak oyun sunucusu

Kurulum düzeni:

~~~text
/opt/idil-games/
  compose.yaml
  Caddyfile
  source/
  secrets/
    zihin-arenasi.env
    caddy.env
~~~

\`source/\` imaj derlemesi için feature worktree kaynaklarının sınırlı kopyasıdır. Sunucuda Compose çalıştırırken \`IDIL_GAMES_SOURCE=/opt/idil-games/source\` ayarla. \`secrets/\` dizini root sahipliğinde 0700, içerideki dosyalar 0600 olmalı. Arena ortam değişkenleri için kaynak içindeki \`services/zihin-arenasi/production.env.example\` dosyasını temel al. Komut satırına, Git'e veya günlük çıktısına sır koyma.

\`arena\` ve \`edge\` profilleri açıkça etkinleştirilir. Arena'nın host portu yok. Her yeni oyun için ayrı servis, ağ ve gerekiyorsa ayrı named volume tanımla. Caddy'yi yalnızca ilgili oyun ağlarına bağla. Arena sonuçları \`idil-games_arena-results\` volume'unda kalır. Tek Arena replikasıyla çalış ve volume'u düzenli yedekle. Konteyneri yeniden oluştururken volume'u koru.

## Yayın onayı sonrasında

Arena için bir alt alan adı seç, A kaydını sunucu IPv4 adresine yönlendir ve varsa AAAA kaydını erişilebilir IPv6 ile doğrula. \`secrets/caddy.env\` içinde \`ARENA_HOST\` ayarla. 80 ve 443 bağlantılarını doğruladıktan sonra Caddy'nin sertifikayı almasını ve yenileyebilmesini sağla. Arena site origin'ini \`ARENA_APP_URL\` olarak, Caddy HTTPS adresini Next.js'teki \`ARENA_GAME_PUBLIC_URL\` ve \`ARENA_GAME_INTERNAL_URL\` olarak kullan. HTTPS ve WSS'i test hesaplarıyla prova et.

Caddy, Arena için bağlantı biletinin kullanıldığı matchmaking, WebSocket ve yetki denetimli yönetim uç noktasını iletir. Yönetim ve metrikleri doğrudan Arena Docker portunu açmadan kullan. Edge profili etkinleştirilmeden önce bağlantı hız limitleri ve yönetim rotasına erişim kısıtlarını hedef ortama göre doğrula.

## Kapalı smoke testi

~~~sh
IDIL_GAMES_SOURCE=/opt/idil-games/source docker compose --profile arena build zihin-arenasi
bash /opt/idil-games/source/ops/idil-games/smoke.sh idil/zihin-arenasi:local
~~~

Smoke testi geçici anahtarlar ve özel Docker ağ ad alanı kullanır. Maç sırasında geçici geri çağrı kesintisi uygular, Arena konteynerini aynı volume ile yeniden oluşturur ve sonucu doğrular. Ardından yalnızca kendi test konteynerlerini ve test volume'unu kaldırır.
