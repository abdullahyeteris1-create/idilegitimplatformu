import {
  ASSIGNMENT_EXERCISE_BY_SLUG,
  isExerciseVisibleInStudentCatalog,
} from "@/lib/assignments/exerciseCatalog";
import { categories as panelCategories, type Category } from "@/components/student-panel-preview/data";

export type PreviewExerciseCard = {
  slug: string;
  title: string;
  href: string;
  description: string;
  tags: string[];
  image?: string;
  premium?: boolean;
};

export type PreviewExerciseGroup = {
  id: string;
  title: string;
  description: string;
  icon: Category["icon"];
  toneColor: string;
  href: string;
  exercises: PreviewExerciseCard[];
};

const CATEGORY_TONE_COLOR: Record<string, string> = {
  eye: "#38a9ff",
  "brain-exercises": "#ffae27",
  attention: "#ff4d80",
  focus: "#c94fff",
  "word-games": "#46dc74",
  fluency: "#31def6",
  assessment: "#778cff",
  memory: "#fb7185",
};

const CATEGORY_DESCRIPTIONS: Record<string, string> = {
  eye: "Göz takibi, kas kontrolü ve göz-beyin koordinasyonunu güçlendiren çalışmalar.",
  attention: "Görsel algı, hızlı fark etme ve seçici dikkati destekleyen çalışmalar.",
  fluency: "Okuma alanını genişleten, metin takibini ve akıcılığı geliştiren çalışmalar.",
  focus: "Dikkati sürdürme, hedefe odaklanma ve hızlı karar verme becerilerini geliştirir.",
  "brain-exercises": "Dikkat, tepki hızı ve zihinsel esnekliği güçlendiren çalışmalar.",
  "word-games": "Kelime bilgisi, hafıza ve hızlı karar verme becerilerini destekler.",
  assessment: "Okuma hızını ve anlama performansını birlikte değerlendirir.",
  memory: "Görsel hafıza, eşleştirme ve parça-bütün algısını geliştiren çalışmalar.",
};

export const CATEGORY_EXERCISE_SLUGS: Record<string, string[]> = {
  eye: ["goz-beyin", "goz-kaslari", "13-nokta-emoji-takip", "buyuyen-sekiller-altigen"],
  attention: ["takistoskop", "anlik-goruntu", "benzer-kelimeler", "kelime-bulma", "goz-egzersizleri-kolonlar", "kare-gorme-alani", "saray-dedektifi", "dikkat-dedektifi"],

  fluency: ["blok-okuma", "golgeleme", "odakli-okuma", "gruplama-calismasi"],
  focus: ["cift-tarafli-odak", "harf-rakam-sayma", "ayni-olani-yakala", "sayi-tablosu"],
  "brain-exercises": ["renk-uyumu", "yeni-karti-bul"],
  "word-games": ["kelime-tahmin", "adam-asmaca", "gorsel-puzzle", "parca-dedektifi", "dikkat-labirenti", "kelime-yarisi", "hafiza-yarisi", "tatli-dukkani", "kayip-nesne", "moda-hafizasi"],
  assessment: ["anlama-testi", "okuma-hizi-testi", "bir-dakika-sesli-okuma", "hecele-dinle-oku", "dinle-sen-oku", "duygulu-okuma"],
  memory: ["hafiza-gelistirme", "kart-hafiza", "kart-eslestirme"],
};

const EXERCISE_CARD_TEXT: Record<string, { description: string; tags: string[] }> = {
  "hafiza-gelistirme": { description: "Kısa süre görünen kutuları aklında tut ve doğru kutuları seç.", tags: ["Hafıza", "Takip"] },
  "13-nokta-emoji-takip": { description: "13 sabit konum arasinda hareket eden emoji veya simgeyi gozlerinle takip et.", tags: ["Goz", "Takip"] },
  "goz-beyin": { description: "Simgeleri gözlerinle takip ederek göz-beyin koordinasyonunu geliştir.", tags: ["Takip", "Koordinasyon"] },
  "goz-kaslari": { description: "Noktasal takip çalışmalarıyla göz kaslarını ve odak sürekliliğini destekle.", tags: ["Göz", "Odak"] },
  "buyuyen-sekiller-altigen": { description: "Büyüyen altıgeni göz hareketleriyle takip ederek görsel odağı destekle.", tags: ["Göz", "Takip"] },
  "goz-calismasi": { description: "Kısa tekrarlarla göz kaslarını ısındıran temel takip çalışması.", tags: ["Göz", "Isınma"] },
  takistoskop: { description: "Kısa süreli kelime gösterimiyle algı hızını geliştir.", tags: ["Algı", "Hız"] },
  "benzer-kelimeler": { description: "Benzer kelimeleri karşılaştır ve aralarındaki farkı hızlı yakala.", tags: ["Ayırt Etme", "Dikkat"] },
  "kelime-bulma": { description: "Metin içindeki hedef kelimeyi hızla tara ve bul.", tags: ["Tarama", "Kelime"] },
  "goz-egzersizleri-kolonlar": { description: "Farklı kelimeleri kolonlar boyunca ritmik göz hareketleriyle takip et.", tags: ["Göz Hareketi", "Ritim"] },
  "kare-gorme-alani": { description: "Merkeze odaklanırken çevredeki iki harfi karşılaştırarak görme alanını genişlet.", tags: ["Görme Alanı", "Odak"] },
  "blok-okuma": { description: "Kelimeleri bloklar halinde görerek okuma alanını genişlet.", tags: ["Okuma", "Ritim"] },
  golgeleme: { description: "Aktif kelime gruplarını takip ederek ritimli okuma alışkanlığı kazan.", tags: ["Takip", "Ritim"] },
  "odakli-okuma": { description: "Seçilen metni odak alanında kelime grupları halinde oku.", tags: ["Odak", "Metin"] },
  "gruplama-calismasi": { description: "Kelime gruplarını tek bakışta algılayarak okuma alanını geliştir.", tags: ["Gruplama", "Okuma Alanı"] },
  "cift-tarafli-odak": { description: "İki tarafı aynı anda takip ederek karar verme hızını güçlendir.", tags: ["Odak", "Hız"] },
  "kelime-yarisi": { description: "Doğru kelimeyi takip ederek şerit değiştir, dikkatini koru ve hızlı karar ver.", tags: ["Kelime", "Görsel Takip"] },
  "hafiza-yarisi": { description: "İki veya üç kişilik eğlenceli hafıza ve eşleştirme oyunu.", tags: ["Serbest Oyun", "Akıl ve Zeka"] },
  "harf-rakam-sayma": { description: "Dağınık karakterler arasından hedef harf veya rakamı hızla say.", tags: ["Sayma", "Odak"] },
  "ayni-olani-yakala": { description: "Arka arkaya aynı gelen öğeyi yakala; dikkat ve tepki hızını güçlendir.", tags: ["Dikkat", "Tepki"] },
  "sayi-tablosu": { description: "Sayıları doğru sırayla bularak görsel tarama becerini geliştir.", tags: ["Sayı", "Tarama"] },
  "renk-uyumu": { description: "Yazının anlamına değil rengine odaklanarak zihinsel esnekliği geliştir.", tags: ["Dikkat", "Tepki"] },
  "yeni-karti-bul": { description: "Kartları hafızanda tut ve sonraki ekranda yeni eklenen kartı bul.", tags: ["Hafıza", "Dikkat"] },
  "kelime-tahmin": { description: "Gizli kelimeyi tahmin ederek kelime farkındalığını geliştir.", tags: ["Kelime", "Tahmin"] },
  "adam-asmaca": { description: "Gizli kelimeyi harf tahminleriyle bul, kelime hafızanı güçlendir.", tags: ["Hafıza", "Kelime"] },
  "gorsel-puzzle": { description: "Parçalara ayrılmış görselleri tamamlayarak parça-bütün algını geliştir.", tags: ["Puzzle", "Görsel"] },
  "parca-dedektifi": { description: "Parçaları birleştir, görsel dikkatini ve problem çözme becerilerini geliştir.", tags: ["Görsel Algı", "Puzzle", "Dikkat"] },
  "dikkat-labirenti": { description: "Yolu gözlerinle takip et, doğru çıkışı bularak dikkatini güçlendir.", tags: ["Takip", "Odak"] },
  "anlama-testi": { description: "Metni oku, hızını ölç ve sorularla anlama oranını gör.", tags: ["Anlama", "Hız"] },
  "okuma-hizi-testi": { description: "Okuma sürenizi ve dakikadaki kelime hızınızı ölçün.", tags: ["Hız", "Okuma"] },
  "bir-dakika-sesli-okuma": { description: "1 dakika boyunca sesli oku, ulaştığın kelimeyi işaretle ve okuma sonucunu gör.", tags: ["Okuma", "Anlama"] },
  "dinle-sen-oku": { description: "Önce metni dinle, sonra aynı metni sesli oku ve anlama sorularını yanıtla.", tags: ["Okuma", "Anlama"] },
  "hecele-dinle-oku": { description: "Heceleri dinle, kelimeyi birleştir ve sen oku.", tags: ["Okuma", "Anlama"] },
  "duygulu-okuma": { description: "Çarkı çevir, duyguyu keşfet ve cümleyi canlandırarak sesli oku!", tags: ["Okuma", "Duygu", "Oyun"] },
  "kart-hafiza": { description: "Gördüğün kartları aklında tut, tekrar edeni doğru seç.", tags: ["Hafıza", "Odak"] },
  "kart-eslestirme": { description: "Aynı görselleri bularak görsel hafızanı güçlendir.", tags: ["Eşleştirme", "Hafıza"] },
  "parcali-resim-kelime": { description: "Parçalı görseli tamamlayarak kelime ve görsel hafızanı birlikte çalıştır.", tags: ["Hafıza", "Görsel"] },
  "tatli-dukkani": { description: "Müşteri siparişlerini aklında tut ve doğru tatlıları seç.", tags: ["Hafıza", "Akıl ve Zeka"] },
  "kayip-nesne": { description: "Sahnedeki nesnelerin yerlerini hatırla ve hedef nesnenin kutusunu bul.", tags: ["Hafıza", "Akıl ve Zeka"] },
  "moda-hafizasi": { description: "Karakterin kıyafet, çanta, ayakkabı ve aksesuar renklerini hatırla ve yeniden giydir.", tags: ["Hafıza", "Akıl ve Zeka"] },
  "saray-dedektifi": { description: "Kısa süre görünen saray dosyasını oku, ayrıntıları hatırla ve soruları yanıtla.", tags: ["Algı", "Dikkat"] },
  "anlik-goruntu": { description: "Bir anlığına beliren kelimeyi tek bakışta algıla ve dört seçenek arasından bul.", tags: ["Algı", "Hız"] },
  "dikkat-dedektifi": { description: "Be\u015F oyun modunda karakter tablolar\u0131n\u0131 tara; hedefleri say, bul ve e\u015Fle\u015Ftir.", tags: ["G\u00F6rsel Dikkat", "5 Oyun Modu"] },
};

const EXERCISE_CARD_IMAGE: Record<string, string> = {
  "parca-dedektifi": "/exercise-visuals/exercises/parca-dedektifi.svg",
  "dikkat-dedektifi": "/dikkat-dedektifi/art/hero-gold.svg",
};

const FALLBACK_ROUTE_BY_SLUG: Record<string, { title: string; route: string }> = {
  "dikkat-dedektifi": { title: "Dikkat Dedektifi", route: "/egzersizler/dikkat-dedektifi" },
  "sayi-tablosu": { title: "Sayı Tablosu", route: "/egzersizler/sayi-tablosu" },
  "yeni-karti-bul": { title: "Yeni Kartı Bul", route: "/egzersizler/yeni-karti-bul" },
  "hafiza-yarisi": { title: "Hafıza Yarışı", route: "/egzersizler/hafiza-yarisi" },
  // Moda Hafizasi henuz assignment kataloguna girmedi (backend/XP entegrasyonu
  // yapilmadi), bu yuzden rotasi hafiza-yarisi gibi buradan cozuluyor.
  "moda-hafizasi": { title: "Moda Hafızası", route: "/egzersizler/moda-hafizasi" },
};

function buildExerciseCard(slug: string): PreviewExerciseCard | null {
  // Gecici olarak askiya alinmis calismalar ogrenci kataloguna hic girmez.
  // Kart uretilmedigi icin kategori listesinden de, "N calisma" sayacindan
  // da (sayac group.exercises.length'ten turer) otomatik olarak dusar.
  // Route ve atanmis gorev baglantilari bundan ETKILENMEZ.
  if (!isExerciseVisibleInStudentCatalog(slug)) {
    return null;
  }

  const catalogEntry = ASSIGNMENT_EXERCISE_BY_SLUG.get(slug);
  const fallback = FALLBACK_ROUTE_BY_SLUG[slug];
  const title = catalogEntry?.title ?? fallback?.title;
  const href = catalogEntry?.route ?? fallback?.route;
  const text = EXERCISE_CARD_TEXT[slug];

  if (!title || !href || !text) {
    return null;
  }

  return { slug, title, href, description: text.description, tags: text.tags, image: EXERCISE_CARD_IMAGE[slug], premium: slug === "dikkat-dedektifi" };
}

export const PREVIEW_EXERCISE_GROUPS: PreviewExerciseGroup[] = panelCategories.map((category) => {
  const slugs = CATEGORY_EXERCISE_SLUGS[category.id] ?? [];
  const exercises = slugs
    .map((slug) => buildExerciseCard(slug))
    .filter((card): card is PreviewExerciseCard => card !== null);

  return {
    id: category.id,
    title: category.title,
    description: CATEGORY_DESCRIPTIONS[category.id] ?? category.title,
    icon: category.icon,
    toneColor: CATEGORY_TONE_COLOR[category.id] ?? "#38a9ff",
    href: category.href,
    exercises,
  };
});

const PARAGRAPH_EXERCISE_GROUP: PreviewExerciseGroup = {
  id: "paragraph-exercises",
  title: "Paragraf Çalışmaları",
  description: "Okuduğunu anlama, ana fikir, çıkarım ve paragraf becerilerini geliştir.",
  icon: "book",
  toneColor: "#31def6",
  href: "/egzersizler?category=paragraph-exercises",
  exercises: [
    {
      slug: "paragraf-calismalari",
      title: "Paragraf Çalışmaları",
      href: "/egzersizler/paragraf-calismalari",
      description: "Ana fikir, yardımcı düşünce, çıkarım ve paragraf bütünlüğü üzerine çalış.",
      tags: ["Ana Fikir", "Çıkarım", "Tamamlama"],
    },
    {
      slug: "paragraf-denemeleri",
      title: "Paragraf Denemeleri",
      href: "/ogrenci/paragraf-denemeleri",
      description: "Süreli denemelerle paragraf becerilerini ölç ve sonuçlarını incele.",
      tags: ["Süreli", "Deneme", "Paragraf"],
    },
  ],
};

export function buildPreviewExerciseGroups(paragraphExercisesEnabled = false): PreviewExerciseGroup[] {
  return paragraphExercisesEnabled ? [...PREVIEW_EXERCISE_GROUPS, PARAGRAPH_EXERCISE_GROUP] : PREVIEW_EXERCISE_GROUPS;
}

export const DEFAULT_PREVIEW_GROUP_ID = PREVIEW_EXERCISE_GROUPS[0]?.id ?? "eye";

export function resolvePreviewGroupId(value: string | null, groups = PREVIEW_EXERCISE_GROUPS): string {
  if (value && groups.some((group) => group.id === value)) {
    return value;
  }

  return DEFAULT_PREVIEW_GROUP_ID;
}
