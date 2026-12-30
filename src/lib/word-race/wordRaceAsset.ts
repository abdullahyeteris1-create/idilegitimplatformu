import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  WORD_RACE_BRIDGE_MESSAGE_SOURCE,
  WORD_RACE_HOST_MESSAGE_SOURCE,
} from "@/lib/word-race/wordRaceBridge";

/**
 * Kelime Yarisi prototipi platforma REACT'E CEVRILMEDEN entegre edilir:
 * `src/exercise-assets/kelime-yarisi.html` bayt bayt korunur ve egzersiz
 * sayfasinin icinde bir iframe'de calisir. Bu modul HTML'i okur ve platformun
 * sonuc/XP akisina baglanmasi icin iki KUCUK, TAMAMEN EKLEMELI kanca enjekte
 * eder. Hicbir mevcut satir degistirilmez veya silinmez; oyun davranisi aynen
 * kalir.
 *
 * Enjeksiyon "anchor" tabanlidir: prototip degisip de kanca noktasi kayarsa
 * yukleme sessizce bozulmaz, hata firlatir (bkz. tests/word-race-*).
 */

export const WORD_RACE_ASSET_PATH = path.join(
  process.cwd(),
  "src",
  "exercise-assets",
  "kelime-yarisi.html",
);

// Oyunun kendi kodundaki iki benzersiz satir. Testler bu iki anchor'in
// prototipte hala tek olarak bulundugunu dogrular.
const START_ANCHOR = "  function startGame(level, { preserveTotals = false } = {}) {";
const FINISH_ANCHOR = '    el("veilOver").classList.remove("hidden");';

// Oyun kodu bir IIFE icinde oldugu icin disaridan `S`'ye erisilemez; kancalar
// bu yuzden fonksiyonlarin ICINE eklenir. Degiskenler `window.` uzerinde
// tutulur ki IIFE'deki hicbir isimle cakismasin.
const START_HOOK = `
    if (!window.__idilWordRaceStartedAt) {
      window.__idilWordRaceStartedAt = Date.now();
      window.parent.postMessage({ source: "${WORD_RACE_BRIDGE_MESSAGE_SOURCE}", type: "started" }, "*");
    }`;

const FINISH_HOOK = `
    try {
      var __idilStart = window.__idilWordRaceStartedAt || Date.now();
      window.__idilWordRaceStartedAt = null;
      window.parent.postMessage({
        source: "${WORD_RACE_BRIDGE_MESSAGE_SOURCE}",
        type: "finished",
        payload: {
          score: S.score,
          correctCount: S.right,
          wrongCount: S.wrong,
          durationSeconds: Math.max(0, Math.round((Date.now() - __idilStart) / 1000)),
          reachedLevel: S.level,
          lanes: S.lanes,
          reachedSpeedMs: S.car.speedMs,
          carId: S.car.id,
          completionReason: reason === "wrongLimit"
            ? "wrong_limit"
            : reason === "allLevelsCompleted"
              ? "all_levels_completed"
              : "user_exit",
          maxWrong: MAX_TOTAL_WRONG
        }
      }, "*");
    } catch (__idilError) {}`;

const POLICE_SPRITE_INJECTION = `  CAR_SPRITES.polis = "/assets/word-race/police-v2.png";\n`;
const TAXI_MOTORCYCLE_NAME_INJECTION = `  CARS.find((car) => car.id === "taksi").name = "Motosiklet";\n`;
const TAXI_MOTORCYCLE_SPRITE_INJECTION = `  CAR_SPRITES.taksi = "/assets/word-race/motorcycle-v1.png";\n`;
const VIPER_GTS_NAME_INJECTION = `  CARS.find((car) => car.id === "viper").name = "Viper GTS";\n`;
const SIXTH_VEHICLE_INJECTION = `  CARS.push({ id: "new-vehicle", name: "TOGG T10X", accent: "#a78bfa", speedMs: 1500 });\n`;
// Orijinal T10X GLB modelinden Blender ile üretilen şeffaf yarış sprite'ı.
const SIXTH_VEHICLE_SPRITE_INJECTION = `  CAR_SPRITES["new-vehicle"] = "/assets/word-race/togg-t10x.png";\n`;
const VIPER_GTS_SPRITE_INJECTION = `  CAR_SPRITES.viper = "/assets/word-race/viper-gts.png";\n`;
const RED_SUPERCAR_SPRITE_INJECTION = `  CAR_SPRITES.spor = "/assets/word-race/red-supercar.png";\n`;

const SHOWROOM_MARKUP = `
      <section class="wrs-gallery" id="wrsGallery" data-state="loading" data-active-model-count="0" aria-label="3D araç galerisi">
        <div class="wrs-gallery-top">
          <div class="wrs-gallery-label">3D showroom</div>
          <div class="wrs-gallery-count" id="wrsGalleryCount"><strong>01</strong> / 06</div>
        </div>
        <div class="wrs-stage" id="wrsStage" aria-label="Aracı döndürmek için fareyle veya dokunarak sürükleyin">
          <div class="wrs-stage-light" aria-hidden="true"></div>
          <div class="wrs-platform-halo" aria-hidden="true"></div>
          <div id="wrsThreeCanvas" aria-hidden="true"></div>
          <img id="wrsFallbackImage" alt="" />
          <div class="wrs-stage-status" id="wrsStageStatus" role="status">ORİJİNAL GLB · YÜKLENİYOR</div>
          <div class="wrs-drag-hint" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none"><path d="M8 11V5a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v2-1a1.5 1.5 0 0 1 3 0v2-1a1.5 1.5 0 0 1 3 0v5a8 8 0 0 1-8 8h-1.3A7 7 0 0 1 5.8 20L2.5 16.5a1.6 1.6 0 0 1 2.3-2.2L8 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
            SÜRÜKLE · 360° GÖRÜNÜM
          </div>
        </div>
        <div class="wrs-specs" aria-live="polite">
          <div class="wrs-spec">
            <span class="wrs-spec-label">Seçili araç</span>
            <strong id="wrsVehicleName">Traktör</strong>
          </div>
          <div class="wrs-spec">
            <span class="wrs-spec-label">Hız aralığı</span>
            <strong id="wrsSpeedValue">5000 ms</strong>
          </div>
          <div class="wrs-spec">
            <div class="wrs-difficulty-row">
              <span class="wrs-spec-label">Görsel ayırt etme</span>
              <span id="wrsDifficultyValue">Kolay · 1/5</span>
            </div>
            <div class="wrs-difficulty-meter" id="wrsDifficultyMeter" aria-label="Kolay, 1 üzerinden 5"></div>
          </div>
        </div>
      </section>
`;

const SHOWROOM_HEAD_ASSETS = `
<link rel="stylesheet" href="/assets/word-race/showroom/showroom.css" />
<script type="importmap">{"imports":{"three":"/assets/word-race/showroom/vendor/three.module.js"}}</script>
`;

const SHOWROOM_SCRIPT_TAG = `<script type="module" src="/assets/word-race/showroom/showroom.js"></script>\n`;
const SIX_VEHICLE_SELECTOR_STYLES = `
  .cars { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
  .cars button { min-width: 0; }
  .cars span { justify-content: center; width: 100%; min-width: 0; line-height: 1.2; flex-wrap: wrap; }
  @media (max-width: 680px) {
    .cars { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  }
`;

// Liderlik tablosu prototipin KENDI sonuc ekranina (#veilOver .sheet) eklenir
// ama prototip dosyasi degistirilmez: asagidaki blok </body> oncesine eklenen
// bagimsiz bir style+script'tir. Oyun kodunun hicbir satirina dokunmaz.
//
// Isimler DAIMA textContent ile yazilir (innerHTML degil) - API'den gelen ad
// hicbir kosulda HTML olarak yorumlanmaz.
const LEADERBOARD_ANCHOR = "</body>";

const LEADERBOARD_BLOCK = `
<style>
  #idilWordRaceLeaderboard { margin: 16px 0 4px; text-align: left; }
  #idilWordRaceLeaderboard h2 { margin: 0 0 8px; font-size: 14px; letter-spacing: -.01em; }
  #idilWordRaceLeaderboard ol { margin: 0; padding: 0; list-style: none; }
  #idilWordRaceLeaderboard li {
    display: flex; align-items: center; gap: 8px;
    padding: 6px 8px; border-radius: 8px; font-size: 13px;
  }
  #idilWordRaceLeaderboard li + li { margin-top: 2px; }
  #idilWordRaceLeaderboard li.me { background: rgba(34,197,94,.14); }
  #idilWordRaceLeaderboard .r { width: 22px; color: var(--muted); font-variant-numeric: tabular-nums; }
  #idilWordRaceLeaderboard .n { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #idilWordRaceLeaderboard .g { color: var(--muted); font-size: 12px; white-space: nowrap; }
  #idilWordRaceLeaderboard .s { font-weight: 600; font-variant-numeric: tabular-nums; }
  #idilWordRaceLeaderboard .empty { color: var(--muted); font-size: 12.5px; margin: 0; }
</style>
<script>
(function () {
  "use strict";

  function container() {
    var sheet = document.querySelector("#veilOver .sheet");
    if (!sheet) return null;

    var box = document.getElementById("idilWordRaceLeaderboard");
    if (!box) {
      box = document.createElement("div");
      box.id = "idilWordRaceLeaderboard";
      var again = document.getElementById("btnAgain");
      if (again && again.parentNode === sheet) sheet.insertBefore(box, again);
      else sheet.appendChild(box);
    }
    return box;
  }

  function render(entries, groupLabel) {
    var box = container();
    if (!box) return;

    box.textContent = "";

    var heading = document.createElement("h2");
    heading.textContent = groupLabel === "Lise" ? "Lise Sıralaması" : "Sınıf Sıralaması";
    box.appendChild(heading);

    if (!entries.length) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "Sınıfında henüz sıralama oluşmadı.";
      box.appendChild(empty);
      return;
    }

    var list = document.createElement("ol");
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      var row = document.createElement("li");
      if (entry.isCurrentStudent) row.className = "me";

      var rank = document.createElement("span");
      rank.className = "r";
      rank.textContent = String(entry.rank) + ".";

      var name = document.createElement("span");
      name.className = "n";
      name.textContent = String(entry.displayName);

      var score = document.createElement("span");
      score.className = "s";
      score.textContent = String(entry.score);

      row.appendChild(rank);
      row.appendChild(name);
      if (entry.classLabel) {
        var grade = document.createElement("span");
        grade.className = "g";
        grade.textContent = String(entry.classLabel);
        row.appendChild(grade);
      }
      row.appendChild(score);
      list.appendChild(row);
    }
    box.appendChild(list);
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent) return;

    var data = event.data;
    if (!data || data.source !== "${WORD_RACE_HOST_MESSAGE_SOURCE}" || data.type !== "leaderboard") return;

    render(
      Array.isArray(data.entries) ? data.entries.slice(0, 10) : [],
      data.groupLabel === "Lise" ? "Lise" : "Sınıf"
    );
  });
})();
</script>
`;

function assertUniqueAnchor(html: string, anchor: string, label: string): void {
  const occurrences = html.split(anchor).length - 1;

  if (occurrences !== 1) {
    throw new Error(
      `Kelime Yarisi kanca noktasi bulunamadi veya benzersiz degil (${label}): ${occurrences} eslesme.`,
    );
  }
}

function injectAfter(html: string, anchor: string, hook: string, label: string): string {
  assertUniqueAnchor(html, anchor, label);
  return html.replace(anchor, `${anchor}${hook}`);
}

function injectBefore(html: string, anchor: string, block: string, label: string): string {
  assertUniqueAnchor(html, anchor, label);
  return html.replace(anchor, `${block}${anchor}`);
}

/**
 * Prototip HTML'ine sonuc koprusunu ve liderlik tablosu bolumunu ekler.
 * Girdi degistirilmez; donen string yalnizca EKLENMIS bloklar icerir.
 */
export function injectWordRaceResultBridge(html: string): string {
  const withSixthCar = injectBefore(
    html,
    "  const SPEED_LEVELS = CARS.map(",
    `${TAXI_MOTORCYCLE_NAME_INJECTION}${VIPER_GTS_NAME_INJECTION}${SIXTH_VEHICLE_INJECTION}`,
    "motorcycle, Viper GTS, and sixth vehicle models",
  );
  const withStartHook = injectAfter(withSixthCar, START_ANCHOR, START_HOOK, "startGame");
  const withFinishHook = injectAfter(withStartHook, FINISH_ANCHOR, FINISH_HOOK, "finish");
  const withVehicleSprites = injectBefore(
    withFinishHook,
    "  const CAR_IMG = {};",
    `${POLICE_SPRITE_INJECTION}${TAXI_MOTORCYCLE_SPRITE_INJECTION}${RED_SUPERCAR_SPRITE_INJECTION}${VIPER_GTS_SPRITE_INJECTION}${SIXTH_VEHICLE_SPRITE_INJECTION}`,
    "vehicle sprites",
  );
  const withResponsiveCarSelector = injectBefore(
    withVehicleSprites,
    "</style>",
    SIX_VEHICLE_SELECTOR_STYLES,
    "six vehicle selector styles",
  );
  const withShowroomMarkup = injectBefore(
    withResponsiveCarSelector,
    '      <div class="legend">',
    SHOWROOM_MARKUP,
    "3D showroom markup",
  );
  const withShowroomAssets = injectBefore(withShowroomMarkup, "</head>", SHOWROOM_HEAD_ASSETS, "3D showroom styles and import map");
  const withLeaderboard = injectBefore(withShowroomAssets, LEADERBOARD_ANCHOR, LEADERBOARD_BLOCK, "leaderboard");

  return injectBefore(withLeaderboard, "</body>", SHOWROOM_SCRIPT_TAG, "lazy GLB showroom module");
}

export async function readWordRaceHtml(): Promise<string> {
  return readFile(WORD_RACE_ASSET_PATH, "utf8");
}

/** Egzersiz sayfasinin iframe'inin yukledigi, koprusu eklenmis HTML. */
export async function readWordRaceGameHtml(): Promise<string> {
  return injectWordRaceResultBridge(await readWordRaceHtml());
}
