import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const { readWordRaceGameHtml } = await import("../src/lib/word-race/wordRaceAsset.ts");
const html = await readWordRaceGameHtml();
const resultsApi = await readFile(path.join(root, "src/app/api/student/results/route.ts"), "utf8");
const carIdRule = resultsApi.match(/carId:\s*\{[\s\S]*?values:\s*\[([^\]]+)\]/)?.[1];
assert.ok(carIdRule, "Kelime Yarışı results API arac allowlist'i bulunmalı");
const allowedCarIds = [...carIdRule.matchAll(/"([^"]+)"/g)].map(([, id]) => id);
for (const id of ["tractor", "taksi", "polis", "spor", "viper", "new-vehicle"]) {
  assert.ok(allowedCarIds.includes(id), `results API ${id} aracını kabul etmeli`);
}
assert.match(html, /CARS\.push\(\{ id: "new-vehicle", name: "TOGG T10X", accent: "#a78bfa", speedMs: 1500 \}\)/);
assert.match(html, /CAR_SPRITES\["new-vehicle"\] = "\/assets\/word-race\/togg-t10x\.png"/);
let testHtml = html;
for (const asset of ["tractor.png", "motorcycle-v1.png", "police-v2.png", "viper-gts.png", "red-supercar.png", "togg-t10x.png"]) {
  const sprite = await readFile(path.join(root, "public/assets/word-race", asset));
  testHtml = testHtml.replace(`/assets/word-race/${asset}`, `data:image/png;base64,${sprite.toString("base64")}`);
}
const screenshotDir = path.join(root, "artifacts/kelime-yarisi-sixth-vehicle");

const expectedCars = [
  ["tractor", "Traktör", 5000],
  ["taksi", "Motosiklet", 4000],
  ["polis", "Polis", 3000],
  ["spor", "Spor", 2500],
  ["viper", "Viper GTS", 2000],
  ["new-vehicle", "TOGG T10X", 1500],
];

test("altıncı araç 1500 ms ile seçilebilir ve tüm araç kartları ekranlara sığar", async () => {
  await mkdir(screenshotDir, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await page.setContent(testHtml);
    await page.waitForFunction(() => {
      const game = window.__game;
      const image = game?.CAR_IMG["new-vehicle"];
      return game?.CARS.length === 6 && image?.complete && image.naturalWidth > 0;
    });

    const fleet = await page.evaluate(() => window.__game.CARS.map(({ id, name, speedMs }) => [id, name, speedMs]));
    assert.deepEqual(fleet, expectedCars);
    assert.equal(await page.locator("#segCar button").count(), 6);
    await page.locator("#segCar button").nth(5).click();
    await page.waitForFunction(() => window.__game.getSelectedCarModel().id === "new-vehicle");
    assert.match(await page.locator("#segCar button").nth(5).innerText(), /TOGG T10X/);
    assert.match(await page.locator("#segCar button").nth(5).innerText(), /1500 ms/);

    const layouts = [
      { name: "desktop", width: 1440, height: 900, rows: 1 },
      { name: "tablet-portrait", width: 800, height: 1280, rows: 1 },
      { name: "tablet-landscape", width: 1280, height: 800, rows: 1 },
      { name: "phone", width: 390, height: 844, rows: 2 },
    ];
    for (const layout of layouts) {
      await page.setViewportSize({ width: layout.width, height: layout.height });
      await page.waitForTimeout(80);
      const metrics = await page.evaluate(() => {
        const grid = document.querySelector("#segCar");
        const buttons = [...grid.querySelectorAll("button")].map((button) => {
          const rect = button.getBoundingClientRect();
          return { left: rect.left, right: rect.right, top: rect.top, width: rect.width };
        });
        return {
          count: buttons.length,
          rows: new Set(buttons.map(({ top }) => Math.round(top))).size,
          overflowsGrid: grid.scrollWidth > grid.clientWidth + 1,
          pageWidth: document.documentElement.scrollWidth,
          buttons,
        };
      });

      assert.equal(metrics.count, 6, `${layout.name}: all six cards are present`);
      assert.equal(metrics.rows, layout.rows, `${layout.name}: expected ${layout.rows} card row(s)`);
      assert.equal(metrics.overflowsGrid, false, `${layout.name}: card grid has no horizontal overflow`);
      assert.ok(metrics.pageWidth <= layout.width, `${layout.name}: page has no horizontal overflow`);
      assert.ok(metrics.buttons.every(({ left, right, width }) => left >= 0 && right <= layout.width && width >= 72),
        `${layout.name}: cards stay visible and readable`);
      await page.screenshot({ path: path.join(screenshotDir, `vehicle-selection-${layout.name}.png`), fullPage: true });
    }

    await page.evaluate(() => window.__game.startGame(1));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForFunction(() => window.__game.S.running && window.__game.S.car.id === "new-vehicle");
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(screenshotDir, "race-togg-t10x.png"), fullPage: true });
    const race = await page.evaluate(() => ({
      id: window.__game.S.car.id,
      speedMs: window.__game.S.car.speedMs,
      selectedSpeedMs: window.__game.S.selectedSpeedMs,
      speedLevelMs: window.__game.getSelectedSpeedLevel().ms,
    }));
    assert.deepEqual(race, {
      id: "new-vehicle",
      speedMs: 1500,
      selectedSpeedMs: 1500,
      speedLevelMs: 1500,
    });
    await page.close();
  } finally {
    await browser.close();
  }
});
