import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const html = await readFile(path.join(process.cwd(), "src/exercise-assets/kelime-yarisi.html"), "utf8");
const sprite = await readFile(path.join(process.cwd(), "public/assets/word-race/tractor.png"));
const testHtml = html.replace("/assets/word-race/tractor.png", `data:image/png;base64,${sprite.toString("base64")}`);
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const screenshotDir = path.join(process.cwd(), "artifacts/kelime-yarisi-tractor");

test("Traktör 5000 ms ile seçim ve yarış ekranlarında görünür", async () => {
  await mkdir(screenshotDir, { recursive: true });
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await page.setContent(testHtml);
    await page.waitForFunction(() => window.__game?.CAR_IMG.tractor?.complete && window.__game.CAR_IMG.tractor.naturalWidth > 0);

    const selection = await page.evaluate(() => ({
      firstCar: window.__game.CARS[0],
      card: document.querySelector("#segCar button")?.innerText,
      imageWidth: window.__game.CAR_IMG.tractor.naturalWidth,
      imageHeight: window.__game.CAR_IMG.tractor.naturalHeight,
    }));
    assert.equal(selection.firstCar.id, "tractor");
    assert.equal(selection.firstCar.name, "Traktör");
    assert.equal(selection.firstCar.speedMs, 5000);
    assert.match(selection.card, /Traktör/);
    assert.match(selection.card, /5000 ms/);
    assert.deepEqual([selection.imageWidth, selection.imageHeight], [692, 1009]);
    await page.screenshot({ path: path.join(screenshotDir, "tractor-selection.png"), fullPage: true });

    await page.evaluate(() => window.__game.startGame(1));
    await page.waitForFunction(() => window.__game.S.running && window.__game.S.car.id === "tractor");
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(screenshotDir, "tractor-race.png"), fullPage: true });
    const race = await page.evaluate(() => ({
      car: window.__game.S.car.id,
      running: window.__game.S.running,
      canvasSize: [document.querySelector("canvas").width, document.querySelector("canvas").height],
    }));
    assert.equal(race.car, "tractor");
    assert.equal(race.running, true);
    assert.ok(race.canvasSize.every((size) => size > 0));
    await page.close();
  } finally {
    await browser.close();
  }
});
