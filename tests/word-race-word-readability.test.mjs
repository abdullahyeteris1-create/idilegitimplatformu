import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const sourcePath = "src/exercise-assets/kelime-yarisi.html";
const afterHtml = await readFile(path.join(root, sourcePath), "utf8");
const beforeHtml = execFileSync("git", ["show", `98daa53:${sourcePath}`], { cwd: root, encoding: "utf8" });
const screenshots = path.join(tmpdir(), "word-race-word-readability");
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;

async function openGame(browser, html, width, height, level) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(html);
  await page.waitForFunction(() => window.__game);
  await page.evaluate((selectedLevel) => {
    const game = window.__game;
    game.startGame(selectedLevel);
    const gate = {
      z: 48,
      oddLane: Math.floor(game.lanesForLevel(selectedLevel) / 2),
      common: "kitap",
      odd: "çiçek",
      lanes: game.lanesForLevel(selectedLevel),
      judged: false,
      flash: 0,
      flashColor: null,
    };
    game.cacheGateMetrics(gate);
    game.S.gates = [gate];
  }, level);
  await page.waitForTimeout(180);
  return page;
}

test("3, 4, 5 ve 6 şeritli kelime kartları tabletlerde okunur, sığar ve perspektifte büyür", async () => {
  await mkdir(screenshots, { recursive: true });
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

  try {
    for (const [width, height] of [[800, 1280], [1280, 800]]) {
      for (const [level, expectedLanes] of [[1, 3], [2, 4], [4, 5], [5, 6]]) {
        const page = await openGame(browser, afterHtml, width, height, level);
        const metrics = await page.evaluate((selectedLevel) => {
          const game = window.__game;
          const gate = game.S.gates[0];
          const ctx = document.querySelector("#game").getContext("2d");
          const cards = [gate.cardMetrics.common, gate.cardMetrics.odd];
          const textWidths = cards.map((card) => {
            ctx.font = `800 ${card.fontSizePx}px system-ui, sans-serif`;
            return Math.max(...card.lines.map((line) => ctx.measureText(line).width));
          });
          const spacingChecks = [84, 48, 0].map((z) => ({
            z,
            scaledCardWidth: Math.max(...cards.map((card) => card.cardWidthPx)) * game.wordPerspectiveScale(z),
            laneWidth: game.laneW(game.lanesForLevel(selectedLevel), z),
          }));
          return {
            lanes: gate.lanes,
            cards,
            textWidths,
            maxCardWidth: gate.cardMetrics.maxCardWidthPx,
            spacingChecks,
            farScale: game.wordPerspectiveScale(84),
            nearScale: game.wordPerspectiveScale(0),
            controls: ["btnLeft", "btnRight"].map((id) => {
              const rect = document.getElementById(id).getBoundingClientRect();
              return { x: rect.x, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
            }),
          };
        }, level);

        assert.equal(metrics.lanes, expectedLanes);
        assert.ok(metrics.cards.every((card) => card.fontSizePx >= 16), `${width}x${height}, level ${level}: font below 16px`);
        assert.ok(metrics.cards.every((card, index) => metrics.textWidths[index] <= metrics.maxCardWidth - card.paddingXPx * 2 + 0.5),
          `${width}x${height}, level ${level}: text exceeds card bounds`);
        assert.ok(metrics.spacingChecks.every((check) => check.scaledCardWidth <= check.laneWidth + 0.5),
          `${width}x${height}, level ${level}: neighboring lane cards can overlap`);
        assert.equal(metrics.farScale, 1);
        assert.ok(metrics.nearScale > metrics.farScale, "word cards must grow as they approach");
        assert.ok(metrics.controls.every((button) => button.width >= 48 && button.height >= 48 && button.x >= 0 && button.right <= width && button.bottom <= height),
          `${width}x${height}, level ${level}: responsive movement buttons regressed`);
        await page.close();
      }
    }

    for (const [level, label] of [[1, "level-1"], [5, "level-5"]]) {
      for (const [width, height, orientation] of [[800, 1280, "portrait"], [1280, 800, "landscape"]]) {
        const before = await openGame(browser, beforeHtml, width, height, level);
        await before.screenshot({ path: path.join(screenshots, `before-${label}-${orientation}-${width}x${height}.png`) });
        await before.close();

        const after = await openGame(browser, afterHtml, width, height, level);
        await after.screenshot({ path: path.join(screenshots, `after-${label}-${orientation}-${width}x${height}.png`) });
        await after.close();
      }
    }
  } finally {
    await browser.close();
  }
});
