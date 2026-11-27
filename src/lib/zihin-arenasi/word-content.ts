import { normalizeWord, shuffle, WORD_GROUPS } from "./words";

// Concrete nouns and everyday vocabulary suitable for classroom play.
const GROUPS = {
  doğa: "ağaç çam meşe çınar söğüt yaprak dal kök toprak kaya çakıl kum ada kıyı vadi tepe yamaç çayır ova mağara",
  hava: "kar dolu sis rüzgâr fırtına çiy gök şimşek gökkuşağı damla hava iklim buhar serinlik gece gündüz sabah akşam ufuk ay",
  hayvanlar: "kedi köpek kuş balık tavşan tilki geyik sincap kirpi kaplumbağa kurbağa kelebek karınca arı çekirge ördek kaz leylek kartal papağan",
  meyveler: "elma armut ayva kayısı şeftali erik dut incir nar portakal mandalina limon muz kivi avokado kestane fındık ceviz badem çilek",
  mutfak: "tabak bardak kaşık çatal tencere tava tepsi kâse kepçe süzgeç sürahi şişe kapak kavanoz elek rende bıçak peçete masa sandalye",
  yiyecekler: "ekmek peynir zeytin yoğurt süt ayran çorba pilav makarna simit börek poğaça salata turşu bal reçel helva dondurma tarhana pide",
  okul: "kalem defter kitap silgi cetvel pergel çanta tahta sıra sınıf ders ödev öğrenci öğretmen sınav soru cevap harf rakam sözlük",
  ev: "kapı pencere perde halı yastık yorgan battaniye koltuk raf dolap çekmece ayna lamba süpürge sepet örtü minder havlu sabun anahtar",
  şehir: "cadde sokak mahalle park meydan durak kavşak kaldırım yol tabela dükkân market kütüphane müze tiyatro istasyon bina çeşme fuar köşk",
  ulaşım: "otobüs tren tramvay vagon uçak gemi vapur sandal bisiklet araba taksi kamyon traktör helikopter tekerlek pedal bilet rota yolcu liman",
  giysi: "gömlek kazak yelek hırka mont ceket pantolon etek çorap atkı bere eldiven şapka şemsiye çizme kemer düğme kolye ayakkabı toka",
  oyun: "top ip seksek oyuncak salıncak kaydırak uçurtma yapboz kukla satranç dama misket yarış takım oyuncu kale gol hedef puan madalya",
} as const;

export const ARENA_WORDS: readonly string[] = [...new Set([
  ...Object.values(GROUPS).flatMap((group) => group.split(" ")).map(normalizeWord),
  ...WORD_GROUPS.map((group) => group.target),
])];

const spellingPool = [...new Set([...WORD_GROUPS.flatMap((group) => [group.target, ...group.decoys]), ...ARENA_WORDS])];

export function selectVocabularyDecoy(anchor: string, excluded: ReadonlySet<string>, random: () => number, preferSimilar = true): string | undefined {
  const similar = preferSimilar ? spellingPool.filter((word) =>
    !excluded.has(word) && (word.startsWith(anchor.slice(0, 2)) || (word[0] === anchor[0] && Math.abs(word.length - anchor.length) < 2)))
    : [];
  const pool = similar.length ? similar : ARENA_WORDS.filter((word) => !excluded.has(word));
  return pool[Math.floor(random() * pool.length)];
}

export function drawVocabularyBoard(count: number, target: string, closeDecoys: number, random: () => number): string[] {
  const words = [target];
  const used = new Set(words);
  while (words.length < count) {
    const word = selectVocabularyDecoy(target, used, random, words.length <= closeDecoys);
    if (word === undefined) break;
    words.push(word);
    used.add(word);
  }
  return shuffle(words, random);
}
