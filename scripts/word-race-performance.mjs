import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { readWordRaceGameHtml } from "../src/lib/word-race/wordRaceAsset.ts";

const root = process.cwd();
const publicRoot = resolve(root, "public");
const scenarios = [
  { label: "desktop-emulation", width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  { label: "tablet-emulation", width: 820, height: 1180, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  { label: "phone-emulation", width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
];
const durationPerProfileMs = Number(process.env.WORD_RACE_BENCHMARK_DURATION_MS) || 30000;

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
};

function percentile(values, fraction) {
  if (!values.length) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

async function startStaticServer() {
  const html = await readWordRaceGameHtml();
  const server = createServer(async (request, response) => {
    const requestPath = decodeURIComponent((request.url || "/").split("?")[0]);
    if (requestPath === "/" || requestPath === "/game") {
      const body = Buffer.from(html);
      response.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "content-length": body.length,
        "cache-control": "no-store",
      });
      response.end(body);
      return;
    }

    const filePath = resolve(publicRoot, `.${requestPath}`);
    if (!filePath.startsWith(`${publicRoot}\\`) && filePath !== publicRoot) {
      response.writeHead(403).end();
      return;
    }

    try {
      const body = await readFile(filePath);
      response.writeHead(200, {
        "content-type": contentTypes[extname(filePath)] || "application/octet-stream",
        "content-length": body.length,
        "cache-control": "no-store",
      });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });

  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const address = server.address();
  return {
    url: `http://127.0.0.1:${address.port}/game`,
    close: () => new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose())),
  };
}

async function measureScenario(browser, server, scenario) {
  const context = await browser.newContext({
    viewport: { width: scenario.width, height: scenario.height },
    deviceScaleFactor: scenario.deviceScaleFactor,
    isMobile: scenario.isMobile,
    hasTouch: scenario.hasTouch,
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const navigation = await page.goto(server.url, { waitUntil: "load" });
  await page.waitForFunction(() => {
    const gallery = document.getElementById("wrsGallery");
    return gallery && (gallery.dataset.state === "ready" || gallery.dataset.state === "fallback");
  }, { timeout: 30000 });
  await page.waitForFunction(() => window.__game?.isEnvironmentReady?.() !== false, { timeout: 30000 });
  if (pageErrors.length) throw new Error(`${scenario.label}: ${pageErrors.join(" | ")}`);

  const load = await page.evaluate(() => {
    const entry = performance.getEntriesByType("navigation")[0];
    const resources = performance.getEntriesByType("resource");
    return {
      firstOpenMs: Math.round(entry?.loadEventEnd || entry?.domContentLoadedEventEnd || 0),
      downloadedBytes: Math.round(resources.reduce((total, item) => total + (item.transferSize || item.encodedBodySize || 0), entry?.transferSize || 0)),
      usedJsHeapBytes: performance.memory?.usedJSHeapSize ?? null,
    };
  });

  const themeReady = await page.evaluate(async () => {
    if (typeof window.__game.setEnvironmentTheme !== "function") return "base";
    return window.__game.setEnvironmentTheme("city");
  });
  await page.waitForFunction(() => window.__game?.isEnvironmentReady?.() !== false, { timeout: 30000 });
  const downloadAfterTheme = await page.evaluate(() => {
    const navigationEntry = performance.getEntriesByType("navigation")[0];
    return Math.round(performance.getEntriesByType("resource").reduce(
      (total, item) => total + (item.transferSize || item.encodedBodySize || 0),
      navigationEntry?.transferSize || 0,
    ));
  });

  const startRequestedAt = await page.evaluate(() => performance.now());
  await page.locator("#btnStart").click();
  await page.waitForFunction(() => window.__game?.S?.running === true);
  const raceStartMs = await page.evaluate((startedAt) => Math.round(performance.now() - startedAt), startRequestedAt);
  const memoryAtStart = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null);

  const frameSample = await page.evaluate(async (durationMs) => new Promise((resolveSample) => {
    const samples = [];
    const startedAt = performance.now();
    const startHeap = performance.memory?.usedJSHeapSize ?? null;
    let peakHeap = startHeap;
    let nextHeapSampleAt = 0;
    let previous = 0;
    function sample(timestamp) {
      if (previous) samples.push(timestamp - previous);
      previous = timestamp;
      if (timestamp - startedAt >= nextHeapSampleAt) {
        const usedHeap = performance.memory?.usedJSHeapSize ?? null;
        if (usedHeap !== null) peakHeap = Math.max(peakHeap ?? 0, usedHeap);
        nextHeapSampleAt += 1000;
      }
      if (timestamp - startedAt < durationMs) {
        requestAnimationFrame(sample);
        return;
      }
      const seconds = Math.max(1, Math.round((timestamp - startedAt) / 1000));
      const buckets = Array.from({ length: seconds }, () => 0);
      let elapsed = 0;
      samples.forEach((frameMs) => {
        elapsed += frameMs;
        const bucket = Math.min(seconds - 1, Math.floor(elapsed / 1000));
        buckets[bucket] += 1;
      });
      resolveSample({
        durationMs: Math.round(timestamp - startedAt),
        averageFps: Math.round(samples.length * 1000 / Math.max(1, timestamp - startedAt) * 10) / 10,
        p95FrameMs: Math.round((samples.sort((left, right) => left - right)[Math.floor(samples.length * .95)] || 0) * 100) / 100,
        lowestOneSecondFps: Math.min(...buckets),
        jsHeapStartBytes: startHeap,
        jsHeapPeakBytes: peakHeap,
      });
    }
    requestAnimationFrame(sample);
  }), durationPerProfileMs);

  const memoryAtEnd = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null);
  const result = {
    profile: scenario.label,
    viewport: `${scenario.width}x${scenario.height}`,
    navigationStatus: navigation?.status() ?? null,
    themeReady,
    firstOpenMs: load.firstOpenMs,
    raceStartMs,
    downloadedBytesBeforeTheme: load.downloadedBytes,
    downloadedBytesAfterTheme: downloadAfterTheme,
    averageFps: frameSample.averageFps,
    lowestOneSecondFps: frameSample.lowestOneSecondFps,
    p95FrameMs: frameSample.p95FrameMs,
    jsHeapBytesAtStart: frameSample.jsHeapStartBytes ?? memoryAtStart ?? load.usedJsHeapBytes,
    jsHeapPeakBytes: frameSample.jsHeapPeakBytes,
    jsHeapBytesAtEnd: memoryAtEnd,
    jsHeapGrowthBytes: memoryAtStart === null || memoryAtEnd === null ? null : memoryAtEnd - memoryAtStart,
  };
  await context.close();
  return result;
}

const server = await startStaticServer();
const browser = await chromium.launch({
  headless: true,
  args: ["--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
});

try {
  const results = [];
  for (const scenario of scenarios) results.push(await measureScenario(browser, server, scenario));
  process.stdout.write(`${JSON.stringify({ measuredAt: new Date().toISOString(), durationPerProfileMs, results }, null, 2)}\n`);
} finally {
  await browser.close();
  await server.close();
}
