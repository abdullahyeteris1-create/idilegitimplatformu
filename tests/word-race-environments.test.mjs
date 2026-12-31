import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const publicRoot = resolve(root, "public");
const deliveryRoot = resolve(root, "docs/kelime-yarisi-environments-v2");
const { readWordRaceGameHtml } = await import("../src/lib/word-race/wordRaceAsset.ts");

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
};

async function startStaticServer() {
  const html = await readWordRaceGameHtml();
  const server = createServer(async (request, response) => {
    const requestPath = decodeURIComponent((request.url || "/").split("?")[0]);
    if (requestPath === "/favicon.ico") {
      response.writeHead(204).end();
      return;
    }
    if (requestPath === "/" || requestPath === "/game") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }
    const filePath = resolve(publicRoot, `.${requestPath}`);
    if (!filePath.startsWith(`${publicRoot}\\`) && filePath !== publicRoot) {
      response.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(filePath);
      response.writeHead(200, { "content-type": mimeTypes[extname(filePath)] || "application/octet-stream" });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  return {
    url: `http://127.0.0.1:${server.address().port}/game`,
    close: () => new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose())),
  };
}

async function launchBrowser() {
  return chromium.launch({
    headless: true,
    args: ["--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
  });
}

test("V2 çevre temaları 3D showroom seçicisinden yarış Canvas'ına yüklenir ve kısa ekran kayıtları üretir", async () => {
  const screenshots = join(deliveryRoot, "screenshots");
  const videos = join(deliveryRoot, "videos");
  await mkdir(screenshots, { recursive: true });
  await mkdir(videos, { recursive: true });
  const sourceModels = resolve(root, "docs/kelime-yarisi-environments-v2/source/models");
  const sourceModelFiles = (await readdir(sourceModels)).filter((file) => file.endsWith(".tscn"));
  assert.equal(sourceModelFiles.length, 26);
  assert.equal(sourceModelFiles.filter((file) => /^1-tree-/.test(file)).length, 8);
  assert.equal(sourceModelFiles.filter((file) => /^2-building-/.test(file)).length, 12);
  assert.equal(sourceModelFiles.filter((file) => /^3-chalet-/.test(file)).length, 6);

  const server = await startStaticServer();
  const browser = await launchBrowser();
  const errors = [];
  try {
    const layoutContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const layoutPage = await layoutContext.newPage();
    layoutPage.on("pageerror", (error) => errors.push(error.message));
    layoutPage.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    await layoutPage.goto(server.url);
    await layoutPage.waitForFunction(() => {
      const gallery = document.getElementById("wrsGallery");
      return gallery && (gallery.dataset.state === "ready" || gallery.dataset.state === "fallback")
        && gallery.dataset.environmentLoading === "false";
    }, { timeout: 30000 }).catch(async (error) => {
      const state = await layoutPage.evaluate(() => ({
        game: Boolean(window.__game),
        gallery: document.getElementById("wrsGallery")?.dataset,
        ready: window.__game?.isEnvironmentReady?.(),
      }));
      throw new Error(`${error.message}; state=${JSON.stringify(state)}; errors=${errors.join(" | ")}`);
    });
    assert.equal(await layoutPage.locator(".wrs-environment-option").count(), 4);
    assert.deepEqual(await layoutPage.locator(".wrs-environment-option").allTextContents().then((labels) => labels.map((label) => label.replace("✳", "").trim())), [
      "Şehir", "Orman", "Alp Kasabası", "Rastgele",
    ]);
    assert.equal(await layoutPage.locator(".wrs-environment-option img").evaluateAll((images) => images.length === 3 && images.every((image) => image.complete && image.naturalWidth > 0)), true);
    for (const [label, width, height] of [
      ["desktop", 1440, 1000],
      ["tablet-landscape", 1280, 800],
      ["tablet-portrait", 1024, 1366],
      ["tablet-compact", 820, 1180],
    ]) {
      await layoutPage.setViewportSize({ width, height });
      const fit = await layoutPage.evaluate(() => {
        const veil = document.getElementById("veilStart");
        return {
          scroll: veil.scrollHeight - veil.clientHeight,
          buttonBottom: document.getElementById("btnStart").getBoundingClientRect().bottom,
          viewportHeight: innerHeight,
        };
      });
      assert.ok(fit.scroll <= 1 && fit.buttonBottom <= fit.viewportHeight, `${label} fits without opening-screen scroll: ${JSON.stringify(fit)}`);
    }
    await layoutPage.locator("#wrsEnvironmentTrigger").click();
    assert.equal(await layoutPage.locator("#wrsEnvironmentMenu").isVisible(), true);
    await layoutPage.locator(".wrs-environment-option[data-environment='random']").click();
    await layoutPage.waitForFunction(() => document.getElementById("wrsGallery")?.dataset.environmentLoading === "false");
    assert.equal(await layoutPage.locator("#wrsEnvironmentCurrentLabel").innerText(), "Rastgele");
    assert.ok(["city", "forest", "alpine"].includes(await layoutPage.evaluate(() => window.__game.getEnvironmentTheme())));
    await layoutContext.close();

    const lowPerformanceContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const lowPerformancePage = await lowPerformanceContext.newPage();
    await lowPerformancePage.addInitScript(() => {
      Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 2 });
      Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 2 });
    });
    await lowPerformancePage.goto(server.url);
    await lowPerformancePage.waitForFunction(() => document.getElementById("wrsGallery")?.dataset.environmentLoading === "false");
    await lowPerformancePage.locator("#btnStart").click();
    await lowPerformancePage.waitForFunction(() => window.__game.S.running === true);
    assert.equal(await lowPerformancePage.evaluate(() => window.__game.S.props.length), 0);
    await lowPerformanceContext.close();

    for (const theme of ["city", "forest", "alpine"]) {
      const context = await browser.newContext({
        viewport: { width: 900, height: 1200 },
        deviceScaleFactor: 1,
        recordVideo: { dir: videos, size: { width: 720, height: 960 } },
      });
      const page = await context.newPage();
      const requestedAtlases = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("request", (request) => {
        const match = request.url().match(/\/environments\/(theme-[123]\.webp)/);
        if (match) requestedAtlases.push(match[1]);
      });
      await page.goto(server.url);
      await page.waitForFunction(() => document.getElementById("wrsGallery")?.dataset.environmentLoading === "false", { timeout: 30000 });
      await page.locator("#wrsEnvironmentTrigger").click();
      await page.locator(`.wrs-environment-option[data-environment='${theme}']`).click();
      await page.waitForFunction((expected) => window.__game.getEnvironmentTheme() === expected && window.__game.isEnvironmentReady(), theme);
      const atlasRequestCount = requestedAtlases.length;
      await page.locator("#btnStart").click();
      await page.waitForFunction(() => window.__game.S.running === true);
      await page.evaluate(() => { window.__propsBeforeRace = window.__game.getEnvironmentProps().slice(); });
      await page.waitForTimeout(3500);
      const state = await page.evaluate(() => ({
        selected: window.__game.getEnvironmentSelection(),
        theme: window.__game.getEnvironmentTheme(),
        propCount: window.__game.getEnvironmentProps().length,
        modelIndexes: window.__game.getEnvironmentProps().map((prop) => prop.modelIndex),
        galleryState: document.getElementById("wrsGallery").dataset.state,
        activeWebglCanvases: document.querySelectorAll("#wrsThreeCanvas canvas").length,
        gameCanvases: document.querySelectorAll("canvas#game").length,
        pooledPropsStable: window.__propsBeforeRace.every((prop, index) => prop === window.__game.getEnvironmentProps()[index]),
      }));
      assert.equal(state.selected, theme);
      assert.equal(state.theme, theme);
      assert.ok(state.propCount >= 4 && state.propCount <= 6);
      const maximumModelIndex = theme === "city" ? 11 : theme === "forest" ? 7 : 5;
      assert.ok(state.modelIndexes.every((index) => index >= 0 && index <= maximumModelIndex));
      assert.equal(state.galleryState, "disposed");
      assert.equal(state.activeWebglCanvases, 0, "race environment uses the existing Canvas 2D loop only");
      assert.equal(state.gameCanvases, 1);
      assert.equal(state.pooledPropsStable, true);
      assert.equal(requestedAtlases.length, atlasRequestCount, "no environment image request is made during the race");
      assert.deepEqual(requestedAtlases.filter((file) => file === `theme-${theme === "city" ? 2 : theme === "forest" ? 1 : 3}.webp`).length, 1);
      await page.screenshot({ path: join(screenshots, `race-${theme}.png`) });
      const video = page.video();
      await context.close();
      if (video) await video.saveAs(join(videos, `race-${theme}.webm`));
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await server.close();
  }
});
