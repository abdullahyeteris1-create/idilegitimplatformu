export const WORD_GROUPS = [
  { target: "KİRAZ", decoys: ["KİRA", "KİRAÇ", "KİRAZLI", "KİRAZLAR", "KİRAZLIK", "KİRAZCI", "KİRALIK"] },
  { target: "ÇİÇEK", decoys: ["ÇİÇEKÇİ", "ÇİÇEKLİ", "ÇİÇEKLER", "ÇİLEK", "ÇİZGİ", "ÇEKİÇ", "ÇİÇEKLİK"] },
  { target: "GÖLGE", decoys: ["GÖL", "GÖLDE", "GÖLGELİ", "GÖZDE", "BÖLGE", "GÖVDE", "GÖLGELER"] },
  { target: "YILDIZ", decoys: ["YILDIZLI", "YILDIZLAR", "YILDIRIM", "YILDIZCIK", "YILDIR", "YALDIZ", "YILAN"] },
  { target: "ÜZÜM", decoys: ["ÜZÜMLÜ", "ÜZÜMLER", "ÜZÜNTÜ", "ÜZÜLMEK", "ÜZENGİ", "ÜZÜMCÜ", "ÜZÜMSÜ"] },
  { target: "KÖPRÜ", decoys: ["KÖPRÜCÜ", "KÖPRÜLER", "KÖPÜK", "KÖRÜK", "KÖPRÜLÜ", "KÖRFEZ", "KÖPRÜDE"] },
  { target: "DENİZ", decoys: ["DENİZCİ", "DENİZLER", "DENGİ", "DERİN", "DEMİR", "DİZİ", "DENİZLİ"] },
  { target: "ORMAN", decoys: ["ORMANCI", "ORMANLIK", "ORMANLAR", "ORAN", "ORHAN", "YORMAN", "HARMAN"] },
  { target: "BULUT", decoys: ["BULUTLU", "BULUTLAR", "BULUTSUZ", "BULGU", "BULUŞ", "BUZUL", "BULUŞMA"] },
  { target: "SERÇE", decoys: ["SERÇELER", "SERÇEM", "SENCE", "SEÇME", "SERVİ", "SEPET", "SERGİ"] },
  { target: "KAVUN", decoys: ["KAVUNLU", "KAVUNLAR", "KAVUK", "KABUK", "KAVUNDA", "SABUN", "KAVAK"] },
  { target: "YAĞMUR", decoys: ["YAĞMURLU", "YAĞMURLUK", "YAĞMURLAR", "YAĞAR", "HAMUR", "ÇAMUR", "YAĞMURDA"] },
  { target: "GÜNEŞ", decoys: ["GÜNEŞLİ", "GÜNEŞLİK", "GÜNEŞLER", "GÜNEŞSİZ", "GÜREŞ", "GÜNLÜK", "GÜNDEM"] },
  { target: "FIRIN", decoys: ["FIRINCI", "FIRINLI", "FIRINLAR", "FIRÇA", "FINDIK", "FIRINDA", "FIRINA"] },
  { target: "IŞIK", decoys: ["IŞIKLI", "IŞIKLAR", "IŞIKSIZ", "IŞIN", "IŞILTI", "IŞIMA", "ISLAK"] },
  { target: "BAHÇE", decoys: ["BAHÇELİ", "BAHÇECİ", "BAHÇELER", "BAHÇEDE", "BOHÇA", "BAHANE", "BAHAR"] },
] as const;

export function normalizeWord(word: string): string {
  return word.trim().normalize("NFC").toLocaleUpperCase("tr-TR");
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

export function drawWords(count: number, random: () => number, target?: string, closeDecoys = 5) {
  const group = WORD_GROUPS.find((entry) => entry.target === target)
    ?? WORD_GROUPS[Math.floor(random() * WORD_GROUPS.length)];
  const words: string[] = [group.target];
  const decoys = [...new Set<string>(group.decoys)].filter((word) => word !== group.target);
  words.push(...shuffle(decoys, random).slice(0, Math.min(closeDecoys, count - 1)));
  const otherWords = shuffle(WORD_GROUPS.map((entry) => entry.target).filter((word) => !words.includes(word)), random);
  words.push(...otherWords.slice(0, Math.max(0, count - words.length)));
  return { target: group.target, words: shuffle(words, random) };
}

export function drawReplacement(target: string, unavailable: readonly string[], recent: readonly string[], random: () => number, similarChance = 0.65): string | undefined {
  const group = WORD_GROUPS.find((entry) => entry.target === target);
  const nearby = group?.decoys.filter((word) => !unavailable.includes(word) && !recent.includes(word)) ?? [];
  const other = WORD_GROUPS.map((entry) => entry.target).filter((word) => word !== target && !unavailable.includes(word) && !recent.includes(word));
  const pool = nearby.length && (other.length === 0 || random() < similarChance) ? nearby : other;
  return pool[Math.floor(random() * pool.length)];
}
