import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const { readWordRaceGameHtml } = await import("../src/lib/word-race/wordRaceAsset.ts");
const html = await readWordRaceGameHtml();

assert.match(html, /CARS\.find\(\(car\) => car\.id === "taksi"\)\.name = "Motosiklet"/);
assert.match(html, /CAR_SPRITES\.taksi = "\/assets\/word-race\/motorcycle-v1\.png"/);

let testHtml = html;
for (const asset of [
  "tractor.png",
  "motorcycle-v1.png",
  "police-v2.png",
  "red-supercar.png",
  "viper-gts.png",
  "togg-t10x.png",
]) {
  const sprite = await readFile(path.join(root, "public/assets/word-race", asset));
  testHtml = testHtml.replace(`/assets/word-race/${asset}`, `data:image/png;base64,${sprite.toString("base64")}`);
}

const screenshotDir = path.join(root, "artifacts/kelime-yarisi-motorcycle-v1");

test("orijinal GLB motosiklet sprite'ı Taksi ID'si ve 4000 ms ile ikinci sırada çalışır", async () => {
  await mkdir(screenshotDir, { recursive: true });
  await writeFile(
    path.join(screenshotDir, "motorcycle-original-glb-render.png"),
    await readFile(path.join(root, "public/assets/word-race/motorcycle-v1.png")),
  );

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

    const bikeImage = await page.evaluate(() => ({
      width: window.__game.CAR_IMG.taksi.naturalWidth,
      height: window.__game.CAR_IMG.taksi.naturalHeight,
      src: window.__game.CAR_IMG.taksi.src,
    }));
    assert.equal(bikeImage.width, 768);
    assert.equal(bikeImage.height, 1536);
    assert.match(bikeImage.src, /^data:image\/png;base64,/);

    const selector = page.locator("#segCar button").nth(1);
    assert.equal(await page.locator("#segCar button").count(), 6);
    await selector.click();
    await page.waitForFunction(() => window.__game.getSelectedCarModel().id === "taksi");
    assert.match(await selector.innerText(), /Motosiklet/);
    assert.doesNotMatch(await selector.innerText(), /Taksi/);
    assert.match(await selector.innerText(), /4000 ms/);
    await page.screenshot({ path: path.join(screenshotDir, "motorcycle-selection.png"), fullPage: true });

    await page.evaluate(() => window.__game.startGame(1));
    await page.waitForFunction(() => window.__game.S.running && window.__game.S.car.id === "taksi");
    const race = await page.evaluate(() => ({
      id: window.__game.S.car.id,
      name: window.__game.S.car.name,
      speedMs: window.__game.S.car.speedMs,
    }));
    assert.deepEqual(race, { id: "taksi", name: "Motosiklet", speedMs: 4000 });
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(screenshotDir, "motorcycle-race.png"), fullPage: true });
  } finally {
    await browser.close();
  }
});
