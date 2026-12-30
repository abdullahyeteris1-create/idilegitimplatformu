import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const { readWordRaceGameHtml } = await import("../src/lib/word-race/wordRaceAsset.ts");
const html = await readWordRaceGameHtml();
assert.match(html, /CARS\.find\(\(car\) => car\.id === "viper"\)\.name = "Viper GTS"/);
assert.match(html, /CAR_SPRITES\.viper = "\/assets\/word-race\/viper-gts\.png"/);

let testHtml = html;
for (const asset of ["tractor.png", "motorcycle-v1.png", "police-v2.png", "togg-t10x.png", "viper-gts.png", "red-supercar.png"]) {
  const sprite = await readFile(path.join(root, "public/assets/word-race", asset));
  testHtml = testHtml.replace(`/assets/word-race/${asset}`, `data:image/png;base64,${sprite.toString("base64")}`);
}

const screenshotDir = path.join(root, "artifacts/kelime-yarisi-viper-gts");

test("Viper GTS özgün GLB sprite'ı ile beşinci sırada 2000 ms çalışır", async () => {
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
    await page.waitForFunction(() => window.__game?.CARS.length === 6 && window.__game.CARS.every((car) => {
      const image = window.__game.CAR_IMG[car.id];
      return image?.complete && image.naturalWidth > 0;
    }));

    const fleet = await page.evaluate(() => window.__game.CARS.map(({ id, name, speedMs }) => [id, name, speedMs]));
    assert.deepEqual(fleet, [
      ["tractor", "Traktör", 5000],
      ["taksi", "Motosiklet", 4000],
      ["polis", "Polis", 3000],
      ["spor", "Spor", 2500],
      ["viper", "Viper GTS", 2000],
      ["new-vehicle", "TOGG T10X", 1500],
    ]);

    const viperImage = await page.evaluate(() => ({
      width: window.__game.CAR_IMG.viper.naturalWidth,
      height: window.__game.CAR_IMG.viper.naturalHeight,
    }));
    assert.ok(viperImage.width > 700 && viperImage.height > 1400);
    assert.equal(await page.locator("#segCar button").count(), 6);
    await page.locator("#segCar button").nth(4).click();
    await page.waitForFunction(() => window.__game.getSelectedCarModel().id === "viper");
    assert.match(await page.locator("#segCar button").nth(4).innerText(), /Viper GTS/);
    assert.match(await page.locator("#segCar button").nth(4).innerText(), /2000 ms/);
    await page.screenshot({ path: path.join(screenshotDir, "viper-gts-selection.png"), fullPage: true });

    await page.evaluate(() => window.__game.startGame(1));
    await page.waitForFunction(() => window.__game.S.running && window.__game.S.car.id === "viper");
    const race = await page.evaluate(() => ({
      id: window.__game.S.car.id,
      name: window.__game.S.car.name,
      speedMs: window.__game.S.car.speedMs,
      selectedSpeedMs: window.__game.S.selectedSpeedMs,
      speedLevelMs: window.__game.getSelectedSpeedLevel().ms,
    }));
    assert.deepEqual(race, {
      id: "viper",
      name: "Viper GTS",
      speedMs: 2000,
      selectedSpeedMs: 2000,
      speedLevelMs: 2000,
    });
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(screenshotDir, "viper-gts-race.png"), fullPage: true });
  } finally {
    await browser.close();
  }
});
