import type { IconName } from "./icons";

export type Category = {
  id: string;
  title: string;
  count: number;
  countLabel?: "egzersiz";
  progress: number;
  icon: IconName;
  tone: "blue" | "pink" | "green" | "purple" | "orange" | "cyan" | "indigo" | "rose";
  href: string;
  description?: string;
  examples?: { title: string; href: string }[];
};

export const categories: Category[] = [
  {
    id: "eye",
    title: "Göz Egzersizleri",
    count: 5,
    progress: 80,
    icon: "eye",
    tone: "blue",
    href: "/egzersizler?category=eye",
    examples: [
      { title: "Göz Beyin", href: "/egzersizler/goz-beyin" },
      { title: "Göz Kasları", href: "/egzersizler/goz-kaslari" },
    ],
  },
  {
    id: "attention",
    title: "Göz Algılama Çalışmaları",
    count: 4,
    progress: 60,
    icon: "target",
    tone: "pink",
    href: "/egzersizler?category=attention",
    examples: [
      { title: "Takistoskop", href: "/egzersizler/takistoskop" },
      { title: "Benzer Kelimeler", href: "/egzersizler/benzer-kelimeler" },
      { title: "Kelime Bulma", href: "/egzersizler/kelime-bulma" },
      { title: "Kelime Kolonları", href: "/egzersizler/goz-egzersizleri-kolonlar" },
    ],
  },
  {
    id: "fluency",
    title: "Metin Çalışmaları",
    count: 4,
    progress: 75,
    icon: "type",
    tone: "green",
    href: "/egzersizler?category=fluency",
    examples: [
      { title: "Blok Okuma", href: "/egzersizler/blok-okuma" },
      { title: "Gölgeleme", href: "/egzersizler/golgeleme" },
      { title: "Odaklı Okuma", href: "/egzersizler/odakli-okuma" },
      { title: "Gruplama", href: "/egzersizler/gruplama-calismasi" },
    ],
  },
  {
    id: "focus",
    title: "Odaklanma",
    count: 4,
    progress: 40,
    icon: "brain",
    tone: "purple",
    href: "/egzersizler?category=focus",
    examples: [
      { title: "Çift Taraflı Odak", href: "/egzersizler/cift-tarafli-odak" },
      { title: "Harf / Rakam", href: "/egzersizler/harf-rakam-sayma" },
      { title: "Sayı Tablosu", href: "/egzersizler/sayi-tablosu" },
      { title: "Aynı Olanı Yakala", href: "/egzersizler/ayni-olani-yakala" },
    ],
  },
  {
    id: "brain-exercises",
    title: "Beyin Egzersizleri",
    count: 2,
    countLabel: "egzersiz",
    progress: 50,
    icon: "brain",
    tone: "indigo",
    href: "/egzersizler?category=brain-exercises",
    description: "Dikkat, tepki hızı, hafıza ve zihinsel esneklik becerilerini geliştiren çalışmalar.",
    examples: [
      { title: "Renk Uyumu", href: "/egzersizler/renk-uyumu" },
      { title: "Yeni Kartı Bul", href: "/egzersizler/yeni-karti-bul" },
    ],
  },
  {
    id: "word-games",
    title: "Akıl ve Zeka Oyunları",
    count: 4,
    countLabel: "egzersiz",
    progress: 70,
    icon: "puzzle",
    tone: "orange",
    href: "/egzersizler?category=word-games",
    examples: [
      { title: "Kelime Tahmin", href: "/egzersizler/kelime-tahmin" },
      { title: "Adam Asmaca", href: "/egzersizler/adam-asmaca" },
      { title: "Görsel Puzzle", href: "/egzersizler/gorsel-puzzle" },
      { title: "Parça Dedektifi", href: "/egzersizler/parca-dedektifi" },
      { title: "Dikkat Labirenti", href: "/egzersizler/dikkat-labirenti" },
    ],
  },
  {
    id: "assessment",
    title: "Okuma & Anlama",
    count: 6,
    progress: 85,
    icon: "book",
    tone: "cyan",
    href: "/egzersizler?category=assessment",
    examples: [
      { title: "Anlama Testi", href: "/egzersizler/anlama-testi" },
      { title: "Okuma Hızı Testi", href: "/egzersizler/okuma-hizi-testi" },
      { title: "Sonuçlar", href: "/sonuc" },
    ],
  },
  {
    id: "memory",
    title: "Hafıza Güçlendirme",
    count: 3,
    progress: 50,
    icon: "grid",
    tone: "rose",
    href: "/egzersizler?category=memory",
    examples: [
      { title: "Hafıza Geliştirme", href: "/egzersizler/hafiza-gelistirme" },
      { title: "Kart Eşleştirme", href: "/egzersizler/kart-eslestirme" },
      { title: "Kart Hafıza", href: "/egzersizler/kart-hafiza" },
    ],
  },
];

export type NavItem = { label: string; icon: IconName; href?: string };

export const navItems: NavItem[] = [
  { label: "Eğitim Programım", icon: "bookOpen", href: "/ogrenci/egitim-programim" },
  { label: "Öğrenci Paneli", icon: "home", href: "/ogrenci-paneli-onizleme" },
  { label: "Ana Sayfa", icon: "house", href: "/ogrenci" },
  { label: "Egzersizler", icon: "checkbox", href: "/egzersizler" },
  { label: "Mental Aritmetik", icon: "calculator", href: "/egzersizler/mental-aritmetik" },
  { label: "Oyun Odaları", icon: "puzzle", href: "/ogrenci/oyun-odalari" },
  { label: "Zihin Arenası", icon: "target", href: "/ogrenci/zihin-arenasi" },
  { label: "Çalışmalarım", icon: "clock" },
  { label: "Sonuçlarım", icon: "medal", href: "/sonuc" },
  { label: "Okuma Testlerim", icon: "bookOpen", href: "/ogrenci/okuma-testlerim" },
  { label: "Raporlarım", icon: "chart", href: "/ogrenci/istatistikler" },
  { label: "Rozetlerim", icon: "badge", href: "/ogrenci/rozetlerim" },
  { label: "Profilim", icon: "user", href: "/ogrenci/profil" },
  { label: "Ayarlar", icon: "settings", href: "/ogrenci/profil" },
];

export const stats: { label: string; value: string; note: string; icon: IconName; tone: string }[] = [
  { label: "Çalışma Süresi", value: "Hazırlanıyor", note: "Süre takibi tüm egzersizlerde tamamlandığında gösterilecek", icon: "sparkles", tone: "cyan" },
  { label: "Bu Haftaki Çalışma", value: "0", note: "Bu hafta tamamladığın egzersiz sayısı", icon: "activity", tone: "pink" },
  { label: "Haftalık Başarı", value: "%0", note: "Bu haftaki çalışmalarının ortalama başarı oranı", icon: "circle", tone: "green" },
  { label: "Günlük Seri", value: "0 gün", note: "Henüz aktif seri yok", icon: "flame", tone: "orange" },
];
