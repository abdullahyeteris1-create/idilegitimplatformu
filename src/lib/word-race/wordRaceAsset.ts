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

const ENVIRONMENT_PICKER_MARKUP = `
          <div class="wrs-environment-picker" id="wrsEnvironmentPicker">
            <button class="wrs-environment-trigger" id="wrsEnvironmentTrigger" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="wrsEnvironmentMenu">
              <img id="wrsEnvironmentCurrentPreview" src="/assets/word-race/environments/preview-city.png" alt="" />
              <span><small>Çevre</small><strong id="wrsEnvironmentCurrentLabel">Şehir</strong></span>
              <span class="wrs-environment-chevron" aria-hidden="true">⌄</span>
            </button>
            <div class="wrs-environment-menu" id="wrsEnvironmentMenu" role="group" aria-label="Çevre teması" hidden>
              <button type="button" class="wrs-environment-option is-active" data-environment="city" aria-pressed="true"><img src="/assets/word-race/environments/preview-city.png" alt="" /><span>Şehir</span></button>
              <button type="button" class="wrs-environment-option" data-environment="forest" aria-pressed="false"><img src="/assets/word-race/environments/preview-forest.png" alt="" /><span>Orman</span></button>
              <button type="button" class="wrs-environment-option" data-environment="alpine" aria-pressed="false"><img src="/assets/word-race/environments/preview-alpine.png" alt="" /><span>Alp Kasabası</span></button>
              <button type="button" class="wrs-environment-option wrs-environment-random" data-environment="random" aria-pressed="false"><span class="wrs-environment-random-mark" aria-hidden="true">✳</span><span>Rastgele</span></button>
            </div>
          </div>`;

const ENVIRONMENT_ENGINE_INJECTION = `
  const IDIL_ENVIRONMENT_THEMES = {
    city: { label: "Şehir", atlas: "/assets/word-race/environments/theme-2.webp", models: 12, themeId: 2 },
    forest: { label: "Orman", atlas: "/assets/word-race/environments/theme-1.webp", models: 8, themeId: 1 },
    alpine: { label: "Alp Kasabası", atlas: "/assets/word-race/environments/theme-3.webp", models: 6, themeId: 3 }
  };
  const IDIL_ENVIRONMENT = { selection: "city", theme: "city", image: null, requestId: 0 };
  function idilEnvironmentSetTheme(selection) {
    const requested = selection === "random"
      ? ["city", "forest", "alpine"][Math.floor(Math.random() * 3)]
      : IDIL_ENVIRONMENT_THEMES[selection] ? selection : "city";
    const current = IDIL_ENVIRONMENT_THEMES[requested];
    IDIL_ENVIRONMENT.selection = selection === "random" ? "random" : requested;
    if (IDIL_ENVIRONMENT.theme === requested && IDIL_ENVIRONMENT.image?.complete && IDIL_ENVIRONMENT.image.naturalWidth) return Promise.resolve(requested);

    const requestId = ++IDIL_ENVIRONMENT.requestId;
    IDIL_ENVIRONMENT.image = null;
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => {
        if (requestId === IDIL_ENVIRONMENT.requestId) {
          IDIL_ENVIRONMENT.theme = requested;
          IDIL_ENVIRONMENT.image = image;
        }
        resolve(requested);
      };
      image.onerror = () => reject(new Error("Çevre görseli yüklenemedi: " + current.atlas));
      image.src = current.atlas;
    });
  }
  function idilEnvironmentDensity() {
    const cores = Number(navigator.hardwareConcurrency) || 8;
    const memory = Number(navigator.deviceMemory) || 8;
    return cores <= 4 || memory <= 4 ? 12 : cores <= 6 || memory <= 8 ? 18 : 26;
  }
  function idilEnvironmentSeedProps() {
    const definition = IDIL_ENVIRONMENT_THEMES[IDIL_ENVIRONMENT.theme];
    const count = idilEnvironmentDensity();
    S.props = [];
    const offset = Math.floor(Math.random() * definition.models);
    for (let i = 0; i < count; i++) {
      const index = (i + offset) % definition.models;
      S.props.push({
        z: -18 + (i / count) * (SPAWN_Z + 32),
        side: Math.random() < .5 ? -1 : 1,
        off: 1.4 + Math.random() * 1.2,
        kind: "v2-model",
        modelIndex: index,
        scale: .9 + Math.random() * .2
      });
    }
  }
  function idilDrawEnvironmentProps() {
    const definition = IDIL_ENVIRONMENT_THEMES[IDIL_ENVIRONMENT.theme];
    const image = IDIL_ENVIRONMENT.image;
    if (!image?.complete || !image.naturalWidth) return;
    for (const prop of S.props) {
      const y = yOf(prop.z);
      if (y < horizonY() - 24 || y > H + 42) continue;
      const roadLeft = roadLeftAt(prop.z);
      const roadWidth = roadWAt(prop.z);
      const depth = Math.max(0, Math.min(1, 1 - depthRatio(prop.z)));
      const perspective = .40 + .60 * depth;
      const size = Math.min(W, H) * .115 * perspective * (prop.scale || 1);
      const x = prop.side < 0
        ? roadLeft - size * (.65 + Math.max(0, prop.off - 1.1) * 1.45)
        : roadLeft + roadWidth + size * (.65 + Math.max(0, prop.off - 1.1) * 1.45);
      if (x + size * .5 < 0 || x - size * .5 > W) continue;
      const index = prop.modelIndex % definition.models;
      const sx = (index % 4) * 256;
      const sy = Math.floor(index / 4) * 256;
      ctx.drawImage(image, sx, sy, 256, 256, x - size / 2, y - size / 2, size, size);
    }
  }
`;

const ENVIRONMENT_DRAW_HOOK = `
    if (IDIL_ENVIRONMENT.image?.complete && IDIL_ENVIRONMENT.image.naturalWidth) {
      idilDrawEnvironmentProps();
      return;
    }
`;

const ENVIRONMENT_SKY_HOOK = `
    if (IDIL_ENVIRONMENT.image?.complete && IDIL_ENVIRONMENT.image.naturalWidth) {
      const colors = IDIL_ENVIRONMENT.theme === "forest"
        ? ["#42754a", "#214f39"]
        : IDIL_ENVIRONMENT.theme === "alpine"
          ? ["#8eaabc", "#c6d3dd"]
          : ["#71807c", "#4d5b5b"];
      const environmentGradient = ctx.createLinearGradient(0, 0, 0, H);
      environmentGradient.addColorStop(0, colors[0]);
      environmentGradient.addColorStop(1, colors[1]);
      ctx.fillStyle = environmentGradient;
      ctx.fillRect(0, 0, W, H);
      return;
    }
`;

const ENVIRONMENT_SEED_HOOK = `
    idilEnvironmentSeedProps();
    return;
`;

const ENVIRONMENT_RECYCLE_CHECK_HOOK = `\n      const __idilEnvironmentPropRecycled = p.z < -18;`;
const ENVIRONMENT_RECYCLE_HOOK = `\n      if (__idilEnvironmentPropRecycled) {\n        p.modelIndex = (p.modelIndex + 1) % IDIL_ENVIRONMENT_THEMES[IDIL_ENVIRONMENT.theme].models;\n        p.scale = .9 + Math.random() * .2;\n      }`;

const SHOWROOM_MARKUP = `
      <section class="wrs-gallery" id="wrsGallery" data-state="loading" data-active-model-count="0" aria-label="3D araç galerisi">
        <div class="wrs-gallery-top">
          <div class="wrs-gallery-label">3D showroom</div>
          ${ENVIRONMENT_PICKER_MARKUP}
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
  const withEnvironmentCore = injectBefore(withShowroomAssets, "  function seedProps() {", ENVIRONMENT_ENGINE_INJECTION, "V2 environment canvas renderer and pooled props");
  const withEnvironmentSeed = injectAfter(withEnvironmentCore, "  function seedProps() {", ENVIRONMENT_SEED_HOOK, "pooled V2 environment setup");
  const withEnvironmentSky = injectAfter(withEnvironmentSeed, "  function drawSky() {", ENVIRONMENT_SKY_HOOK, "theme ground colors");
  const withEnvironmentDraw = injectAfter(withEnvironmentSky, "  function drawProps() {", ENVIRONMENT_DRAW_HOOK, "V2 sprite rendering");
  const withEnvironmentRecycleCheck = injectAfter(withEnvironmentDraw, "p.z -= v * dt;", ENVIRONMENT_RECYCLE_CHECK_HOOK, "pooled model recycle check");
  const withEnvironmentRecycle = injectAfter(
    withEnvironmentRecycleCheck,
    "if (p.z < -18) { p.z += SPAWN_Z + 32; p.side = Math.random() < .5 ? -1 : 1; p.kind = pickProp(); p.off = 1.15 + Math.random() * 1.5; }",
    ENVIRONMENT_RECYCLE_HOOK,
    "pooled model rotation",
  );
  const withEnvironmentApi = injectAfter(withEnvironmentRecycle, "  window.__game = {", "\n    setEnvironmentTheme: idilEnvironmentSetTheme,\n    getEnvironmentTheme: () => IDIL_ENVIRONMENT.theme,\n    getEnvironmentSelection: () => IDIL_ENVIRONMENT.selection,\n    isEnvironmentReady: () => Boolean(IDIL_ENVIRONMENT.image?.complete && IDIL_ENVIRONMENT.image.naturalWidth),", "environment theme API");
  const withLeaderboard = injectBefore(withEnvironmentApi, LEADERBOARD_ANCHOR, LEADERBOARD_BLOCK, "leaderboard");

  return injectBefore(withLeaderboard, "</body>", SHOWROOM_SCRIPT_TAG, "lazy GLB showroom module");
}

export async function readWordRaceHtml(): Promise<string> {
  return readFile(WORD_RACE_ASSET_PATH, "utf8");
}

/** Egzersiz sayfasinin iframe'inin yukledigi, koprusu eklenmis HTML. */
export async function readWordRaceGameHtml(): Promise<string> {
  return injectWordRaceResultBridge(await readWordRaceHtml());
}
