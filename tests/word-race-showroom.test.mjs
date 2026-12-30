import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const publicRoot = resolve(root, "public");
const artifacts = resolve(root, "artifacts/kelime-yarisi-3d-showroom");
const { readWordRaceGameHtml } = await import("../src/lib/word-race/wordRaceAsset.ts");

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
};

async function startStaticServer() {
  const html = await readWordRaceGameHtml();
  const server = createServer(async (request, response) => {
    const requestPath = decodeURIComponent((request.url || "/").split("?")[0]);
    if (requestPath === "/favicon.ico") {
      response.writeHead(204);
      response.end();
      return;
    }
    if (requestPath === "/" || requestPath === "/game") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }

    const filePath = resolve(publicRoot, `.${requestPath}`);
    if (!filePath.startsWith(`${publicRoot}\\`) && filePath !== publicRoot) {
      response.writeHead(403);
      response.end();
      return;
    }

    try {
      const bytes = await readFile(filePath);
      response.writeHead(200, {
        "content-type": mimeTypes[extname(filePath)] || "application/octet-stream",
        "cache-control": "no-store",
      });
      response.end(bytes);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });

  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const address = server.address();
  return {
    url: `http://127.0.0.1:${address.port}/game`,
    close: () => new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose())),
  };
}

async function launchBrowser() {
  return chromium.launch({
    headless: true,
    args: ["--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
  });
}

test("3D showroom tüm orijinal GLB araçlarını tek sahnede yükler, döner ve responsif kalır", async () => {
  await mkdir(artifacts, { recursive: true });
  const server = await startStaticServer();
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    recordVideo: { dir: artifacts, size: { width: 1280, height: 900 } },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("response", (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });

  try {
    await page.goto(server.url);
    await page.waitForFunction(() => window.__game?.CARS?.length === 6);
    try {
      await page.waitForFunction(() => {
        const gallery = document.getElementById("wrsGallery");
        return gallery?.dataset.state === "ready" && gallery.dataset.loadedModel === "tractor";
      }, { timeout: 30000 });
    } catch (error) {
      throw new Error(`${error.message}; state=${await page.locator("#wrsGallery").getAttribute("data-state")}; errors=${errors.join(" | ")}`);
    }

    const originalFleet = await page.evaluate(() => window.__game.CARS.map(({ id, name, speedMs }) => [id, name, speedMs]));
    assert.deepEqual(originalFleet, [
      ["tractor", "Traktör", 5000],
      ["taksi", "Motosiklet", 4000],
      ["polis", "Polis", 3000],
      ["spor", "Spor", 2500],
      ["viper", "Viper GTS", 2000],
      ["new-vehicle", "TOGG T10X", 1500],
    ]);
    assert.equal(await page.locator("#wrsThreeCanvas canvas").count(), 1);
    assert.equal(await page.locator("#wrsGallery").getAttribute("data-active-model-count"), "1");
    assert.equal(await page.locator("#segCar button").count(), 6);

    await page.waitForTimeout(1150);
    const angleBeforeDrag = Number(await page.locator("#wrsGallery").getAttribute("data-rotation"));
    assert.ok(angleBeforeDrag > 0.5, `automatic rotation advanced by ${angleBeforeDrag} radians`);

    const stageBounds = await page.locator("#wrsStage").boundingBox();
    await page.mouse.move(stageBounds.x + stageBounds.width / 2, stageBounds.y + stageBounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(stageBounds.x + stageBounds.width / 2 + 72, stageBounds.y + stageBounds.height / 2, { steps: 5 });
    await page.mouse.up();
    const angleAfterDrag = Number(await page.locator("#wrsGallery").getAttribute("data-rotation"));
    assert.ok(angleAfterDrag > angleBeforeDrag + 0.4, "pointer drag rotates the selected model");

    const expected = ["tractor", "taksi", "polis", "spor", "viper", "new-vehicle"];
    for (let index = 0; index < expected.length; index += 1) {
      const id = expected[index];
      await page.locator(`#segCar button:nth-child(${index + 1})`).click();
      await page.waitForFunction((expectedId) => {
        const gallery = document.getElementById("wrsGallery");
        return gallery?.dataset.state === "ready"
          && gallery.dataset.loadedModel === expectedId
          && gallery.dataset.activeModelCount === "1";
      }, id, { timeout: 30000 });
      assert.equal(await page.locator("#wrsThreeCanvas canvas").count(), 1);
      assert.match(await page.locator("#wrsVehicleName").innerText(), /.+/);
    }

    for (const [label, width, height] of [
      ["desktop", 1920, 1080],
      ["desktop-1600", 1600, 900],
      ["desktop-1536", 1536, 864],
      ["desktop-1366", 1366, 768],
      ["desktop-1280", 1280, 720],
      ["ipad-pro-landscape", 1366, 1024],
      ["ipad-pro-portrait", 1024, 1366],
      ["galaxy-a9-landscape", 1280, 800],
      ["galaxy-a9-portrait", 800, 1280],
      ["tablet-landscape", 1280, 800],
      ["tablet-portrait", 800, 1280],
      ["phone", 390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      const dimensions = await page.evaluate(() => ({
        viewportWidth: document.documentElement.clientWidth,
        appWidth: document.getElementById("app").clientWidth,
        sheetScrollWidth: document.querySelector("#veilStart .sheet").scrollWidth,
        sheetClientWidth: document.querySelector("#veilStart .sheet").clientWidth,
      }));
      assert.ok(dimensions.sheetScrollWidth <= dimensions.sheetClientWidth + 1, `${label} has no horizontal sheet overflow`);
      assert.ok(dimensions.appWidth <= dimensions.viewportWidth, `${label} gallery fits viewport width`);
      if (width >= 700) {
        const fit = await page.evaluate(() => {
          const veil = document.getElementById("veilStart");
          veil.scrollTop = 0;
          const start = document.getElementById("btnStart").getBoundingClientRect();
          return { scroll: veil.scrollHeight - veil.clientHeight, bottom: start.bottom, height: innerHeight };
        });
        assert.ok(fit.scroll <= 1 && fit.bottom <= fit.height, `${label} fits without scrolling: ${JSON.stringify(fit)}`);
      }
      assert.equal(await page.locator("#wrsDifficultyMeter, #wrsDifficultyValue").count(), 0);
      await page.screenshot({ path: join(artifacts, `showroom-${label}.png`) });
    }

    await page.locator("#btnStart").click();
    await page.waitForFunction(() => document.getElementById("wrsGallery")?.dataset.state === "disposed");
    assert.equal(await page.locator("#wrsThreeCanvas canvas").count(), 0);
    assert.equal(await page.evaluate(() => window.__game.S.running), true);
    assert.equal(await page.evaluate(() => window.__game.S.car.id), "new-vehicle");
    assert.deepEqual(errors, []);
  } finally {
    const video = page.video();
    await context.close();
    if (video) await video.saveAs(join(artifacts, "showroom-selection-and-rotation.webm"));
    await browser.close();
    await server.close();
  }
});

test("WebGL kullanılamadığında açılış ekranı PNG sprite ile çalışır", async () => {
  const server = await startStaticServer();
  const browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 2 });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("response", (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });

  try {
    await page.goto(server.url);
    try {
      await page.waitForFunction(() => document.getElementById("wrsGallery")?.dataset.state === "fallback", { timeout: 5000 });
    } catch (error) {
      throw new Error(`${error.message}; state=${await page.locator("#wrsGallery").getAttribute("data-state")}; errors=${errors.join(" | ")}`);
    }
    assert.equal(await page.locator("#wrsFallbackImage").evaluate((image) => image.complete && image.naturalWidth > 0), true);
    assert.equal(await page.locator("#wrsThreeCanvas canvas").count(), 0);
    assert.equal(await page.locator("#segCar button").count(), 6);
  } finally {
    await context.close();
    await browser.close();
    await server.close();
  }
});
