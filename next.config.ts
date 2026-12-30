import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  // Kelime Yarisi ve Hafiza Yarisi HTML'leri calisma aninda diskten okunuyor;
  // dosyalar `public/` altinda olmadigi icin serverless bundle'a acikca dahil
  // edilmeli (aksi halde local calisir, Vercel'de 500 doner).
  outputFileTracingIncludes: {
    "/egzersizler/kelime-yarisi/oyun": ["src/exercise-assets/kelime-yarisi.html"],
    "/preview/kelime-yarisi/content": ["src/exercise-assets/kelime-yarisi.html"],
    "/egzersizler/hafiza-yarisi/oyun": ["src/exercise-assets/hafiza-yarisi.html"],
  },
  async headers() {
    return [
      {
        source: "/preview/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "no-store, max-age=0, must-revalidate" },
        ],
      },
      {
        source: "/exercise-visuals/parca-dedektifi/images/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }],
      },
      {
        source: "/exercise-visuals/parca-dedektifi/game.html",
        headers: [{ key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=3600" }],
      },
      {
        source: "/exercise-visuals/parca-dedektifi/gallery.json",
        headers: [{ key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=3600" }],
      },
    ];
  },
};

export default nextConfig;
