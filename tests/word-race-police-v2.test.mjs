import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const { readWordRaceGameHtml } = await import("../src/lib/word-race/wordRaceAsset.ts");
const html = await readWordRaceGameHtml();
assert.match(html, /CAR_SPRITES\.polis = "\/assets\/word-race\/police-v2\.png"/);
let testHtml = html;
for (const asset of ["tractor.png", "motorcycle-v1.png", "police-v2.png", "viper-gts.png", "red-supercar.png", "togg-t10x.png"]) {
  const sprite = await readFile(path.join(root, "public/assets/word-race", asset));
  testHtml = testHtml.replace(`/assets/word-race/${asset}`, `data:image/png;base64,${sprite.toString("base64")}`);
}
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const screenshotDir = path.join(root, "artifacts/kelime-yarisi-police-v2");

test("GLB’den render edilen Polis sprite’ı 3000 ms ile seçime ve yarışa bağlanır", async () => {
  await mkdir(screenshotDir, { recursive: true });
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await page.setContent(testHtml);
    await page.waitForFunction(() => window.__game?.CAR_IMG.polis?.complete && window.__game.CAR_IMG.polis.naturalWidth > 0);

    const fleet = await page.evaluate(() => ({
      cars: window.__game.CARS.map(({ id, name, speedMs }) => [id, name, speedMs]),
      spriteSize: [window.__game.CAR_IMG.polis.naturalWidth, window.__game.CAR_IMG.polis.naturalHeight],
    }));
    assert.deepEqual(fleet.cars, [
      ["tractor", "Traktör", 5000],
      ["taksi", "Motosiklet", 4000],
      ["polis", "Polis", 3000],
      ["spor", "Spor", 2500],
      ["viper", "Viper GTS", 2000],
      ["new-vehicle", "TOGG T10X", 1500],
    ]);
    assert.deepEqual(fleet.spriteSize, [1014, 1891]);

    await page.evaluate(() => window.__game.selectCar("polis"));
    const selection = await page.evaluate(() => ({
      selected: window.__game.getSelectedCarModel().id,
      card: document.querySelectorAll("#segCar button")[2]?.innerText,
    }));
    assert.equal(selection.selected, "polis");
    assert.match(selection.card, /Polis/);
    assert.match(selection.card, /3000 ms/);
    await page.screenshot({ path: path.join(screenshotDir, "police-selection.png"), fullPage: true });

    await page.evaluate(() => window.__game.startGame(1));
    await page.waitForFunction(() => window.__game.S.running && window.__game.S.car.id === "polis");
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(screenshotDir, "police-race.png"), fullPage: true });
    assert.equal(await page.evaluate(() => window.__game.S.car.speedMs), 3000);
    assert.ok(await page.locator("#game").evaluate((canvas) => canvas.width > 0 && canvas.height > 0));
    await page.close();
  } finally {
    await browser.close();
  }
});
