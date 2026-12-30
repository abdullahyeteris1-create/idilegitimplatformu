import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const { readWordRaceGameHtml } = await import("../src/lib/word-race/wordRaceAsset.ts");
const html = await readWordRaceGameHtml();
assert.match(html, /CAR_SPRITES\.spor = "\/assets\/word-race\/red-supercar\.png"/);

let testHtml = html;
for (const asset of ["tractor.png", "motorcycle-v1.png", "police-v2.png", "viper-gts.png", "red-supercar.png", "togg-t10x.png"]) {
  const sprite = await readFile(path.join(root, "public/assets/word-race", asset));
  testHtml = testHtml.replace(`/assets/word-race/${asset}`, `data:image/png;base64,${sprite.toString("base64")}`);
}

const screenshotDir = path.join(root, "artifacts/kelime-yarisi-red-supercar");

test("kırmızı supercar GLB sprite'ı Spor ID'si ve 2500 ms ile dördüncü sırada çalışır", async () => {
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

    const sportImage = await page.evaluate(() => ({
      width: window.__game.CAR_IMG.spor.naturalWidth,
      height: window.__game.CAR_IMG.spor.naturalHeight,
    }));
    assert.ok(sportImage.width > 700 && sportImage.height > 1400);
    assert.equal(await page.locator("#segCar button").count(), 6);
    await page.locator("#segCar button").nth(3).click();
    await page.waitForFunction(() => window.__game.getSelectedCarModel().id === "spor");
    assert.match(await page.locator("#segCar button").nth(3).innerText(), /Spor/);
    assert.match(await page.locator("#segCar button").nth(3).innerText(), /2500 ms/);
    await page.screenshot({ path: path.join(screenshotDir, "red-supercar-selection.png"), fullPage: true });

    await page.evaluate(() => window.__game.startGame(1));
    await page.waitForFunction(() => window.__game.S.running && window.__game.S.car.id === "spor");
    const race = await page.evaluate(() => ({
      id: window.__game.S.car.id,
      name: window.__game.S.car.name,
      speedMs: window.__game.S.car.speedMs,
      selectedSpeedMs: window.__game.S.selectedSpeedMs,
      speedLevelMs: window.__game.getSelectedSpeedLevel().ms,
    }));
    assert.deepEqual(race, {
      id: "spor",
      name: "Spor",
      speedMs: 2500,
      selectedSpeedMs: 2500,
      speedLevelMs: 2500,
    });
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(screenshotDir, "red-supercar-race.png"), fullPage: true });
  } finally {
    await browser.close();
  }
});
