import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const sourcePath = "src/exercise-assets/kelime-yarisi.html";
const afterHtml = await readFile(path.join(root, sourcePath), "utf8");
const beforeHtml = execFileSync("git", ["show", `origin/main:${sourcePath}`], { cwd: root, encoding: "utf8" });
const screenshots = path.join(root, "previews", "kelime-yarisi-single-line-words", "screenshots");
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844 },
  { name: "tablet-landscape", width: 1280, height: 800 },
  { name: "tablet-portrait", width: 800, height: 1280 },
];
const laneLevels = [
  { level: 1, lanes: 3 },
  { level: 2, lanes: 4 },
  { level: 4, lanes: 5 },
  { level: 5, lanes: 6 },
];

async function openGame(browser, html, viewport, level, screenshotWord = false) {
  const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
  await page.setContent(html);
  await page.waitForFunction(() => window.__game);
  await page.evaluate(({ selectedLevel, includeGate }) => {
    const game = window.__game;
    game.startGame(selectedLevel);
    game.S.paused = true;
    if (includeGate) {
      const gate = {
        z: 24,
        oddLane: Math.floor(game.lanesForLevel(selectedLevel) / 2),
        common: "deniz",
        odd: "beniz",
        lanes: game.lanesForLevel(selectedLevel),
        judged: false,
        flash: 0,
        flashColor: null,
      };
      game.cacheGateMetrics(gate);
      game.S.gates = [gate];
    }
  }, { selectedLevel: level.level, includeGate: screenshotWord });
  return page;
}

test("3, 4, 5 ve 6 şeritli kelime satırları tüm ekranlarda tek satır, eş boyutlu ve çakışmasız", async () => {
  await mkdir(screenshots, { recursive: true });
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

  try {
    for (const viewport of viewports) {
      for (const level of laneLevels) {
        const page = await openGame(browser, afterHtml, viewport, level);
        const result = await page.evaluate((selectedLevel) => {
          const game = window.__game;
          const ctx = document.querySelector("#game").getContext("2d");
          const words = game.WORD_TIERS.flat();
          const rows = words.map(([common, odd]) => {
            const gate = { z: 48, oddLane: 0, common, odd, lanes: game.lanesForLevel(selectedLevel) };
            game.cacheGateMetrics(gate);
            const cards = [gate.cardMetrics.common, gate.cardMetrics.odd];
            const textWidths = cards.map((card, index) => {
              ctx.font = `800 ${card.fontSizePx}px system-ui, sans-serif`;
              return ctx.measureText(index === 0 ? common : odd).width;
            });
            const spacing = [84, 63, 42, 21, 0].map((z) => ({
              z,
              scaledCardWidth: cards[0].cardWidthPx * game.wordPerspectiveScale(z),
              laneWidth: game.laneW(game.lanesForLevel(selectedLevel), z),
            }));
            return {
              words: [common, odd],
              cards: cards.map(({ cardWidthPx, cardHeightPx, fontSizePx, paddingXPx, lines }) => ({
                cardWidthPx, cardHeightPx, fontSizePx, paddingXPx, lines,
              })),
              textWidths,
              spacing,
            };
          });
          return {
            rows,
            perspectiveFar: game.wordPerspectiveScale(84),
            perspectiveNear: game.wordPerspectiveScale(0),
            controls: ["btnLeft", "btnRight"].map((id) => {
              const rect = document.getElementById(id).getBoundingClientRect();
              return { x: rect.x, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
            }),
            app: document.getElementById("app").getBoundingClientRect().toJSON(),
          };
        }, level.level);

        assert.ok(result.rows.length >= 40, "the full existing word pool should be covered");
        for (const row of result.rows) {
          const [common, odd] = row.cards;
          assert.deepEqual(common.lines, [row.words[0]], `${viewport.name}, level ${level.level}: common word wrapped`);
          assert.deepEqual(odd.lines, [row.words[1]], `${viewport.name}, level ${level.level}: odd word wrapped`);
          assert.equal(common.fontSizePx, odd.fontSizePx, "words in one row must share font size");
          assert.equal(common.cardWidthPx, odd.cardWidthPx, "words in one row must share card width");
          assert.equal(common.cardHeightPx, odd.cardHeightPx, "words in one row must share card height");
          assert.ok(row.textWidths.every((width, index) => width <= common.cardWidthPx - common.paddingXPx * 2 + 0.5),
            `${viewport.name}, level ${level.level}: a word is clipped or outside its card`);
          assert.ok(row.spacing.every((sample) => sample.scaledCardWidth <= sample.laneWidth + 0.75),
            `${viewport.name}, level ${level.level}: neighboring cards overlap at z=${row.spacing.find((sample) => sample.scaledCardWidth > sample.laneWidth + 0.75)?.z}`);
        }
        assert.equal(result.perspectiveFar, 1);
        assert.ok(result.perspectiveNear > result.perspectiveFar, "cards must retain their near-field growth");
        assert.ok(result.controls.every((button) => button.width >= 48 && button.height >= 48 && button.x >= 0 && button.right <= viewport.width && button.top >= 0 && button.bottom <= viewport.height),
          `${viewport.name}, level ${level.level}: a control button is clipped`);
        assert.ok(result.app.width <= viewport.width && result.app.height <= viewport.height, `${viewport.name}: game app exceeds viewport`);
        await page.close();
      }
    }

    for (const viewport of viewports) {
      for (const level of laneLevels.filter(({ lanes }) => lanes >= 5)) {
        const label = `${level.lanes}-lanes-${viewport.name}-${viewport.width}x${viewport.height}`;
        const before = await openGame(browser, beforeHtml, viewport, level, true);
        await before.screenshot({ path: path.join(screenshots, `before-${label}.png`) });
        await before.close();

        const after = await openGame(browser, afterHtml, viewport, level, true);
        await after.screenshot({ path: path.join(screenshots, `after-${label}.png`) });
        await after.close();
      }
    }
  } finally {
    await browser.close();
  }
});
