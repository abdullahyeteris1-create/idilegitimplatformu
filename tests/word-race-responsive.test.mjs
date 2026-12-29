import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const html = await readFile(path.join(root, "src/exercise-assets/kelime-yarisi.html"), "utf8");
const baselineHtml = execFileSync("git", ["show", "origin/main:src/exercise-assets/kelime-yarisi.html"], {
  cwd: root,
  encoding: "utf8",
});
const screenshots = path.join(tmpdir(), "word-race-responsive");

test("Kelime Yarışı oyun kontrolleri tüm hedef ekranlarda görünür ve resize oyunu korur", async () => {
  await mkdir(screenshots, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.setContent(`<!doctype html><html><head><style>
      *{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden}
      main{height:100vh;height:100dvh;display:flex;flex-direction:column;overflow:hidden;background:#020617}
      header{height:32px;flex:none;color:#fff;font:12px sans-serif;padding:8px}
      iframe{width:100%;flex:1;min-height:0;border:0}
    </style></head><body><main><header>Kelime Yarışı</header><iframe></iframe></main></body></html>`);
    const frame = page.frameLocator("iframe");
    await page.locator("iframe").evaluate((iframe, source) => { iframe.srcdoc = source; }, html);
    await page.waitForFunction(() => {
      const frame = document.querySelector("iframe");
      return frame?.contentWindow?.__game;
    });
    await page.locator("iframe").evaluate((iframe) => iframe.contentWindow.__game.startGame(1));

    const beforePage = await browser.newPage({ viewport: { width: 800, height: 1280 } });
    await beforePage.setContent(`<!doctype html><html><head><style>
      *{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden}
      main{min-height:100vh;display:flex;flex-direction:column;background:#020617}
      header{height:32px;flex:none;color:#fff;font:12px sans-serif;padding:8px}
      iframe{width:100%;flex:1;border:0;min-height:calc(100dvh - 2.5rem)}
    </style></head><body><main><header>Kelime Yarışı</header><iframe></iframe></main></body></html>`);
    await beforePage.locator("iframe").evaluate((iframe, source) => { iframe.srcdoc = source; }, baselineHtml);
    await beforePage.waitForFunction(() => document.querySelector("iframe")?.contentWindow?.__game);
    await beforePage.locator("iframe").evaluate((iframe) => iframe.contentWindow.__game.startGame(1));
    await beforePage.screenshot({ path: path.join(screenshots, "before-portrait-800x1280.png") });
    await beforePage.setViewportSize({ width: 1280, height: 800 });
    await beforePage.waitForTimeout(100);
    await beforePage.screenshot({ path: path.join(screenshots, "before-landscape-1280x800.png") });
    await beforePage.close();

    const sizes = [
      [800, 1280], [1280, 800], [768, 1024], [1024, 768],
      [834, 1194], [1194, 834], [900, 1440], [1440, 900],
      [390, 844], [1920, 1080],
    ];

    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(80);
      const result = await page.locator("iframe").evaluate((iframe) => {
        const app = iframe.contentDocument.querySelector("#app");
        const buttons = ["btnLeft", "btnRight"].map((id) => {
          const rect = iframe.contentDocument.getElementById(id).getBoundingClientRect();
          return { x: iframe.getBoundingClientRect().x + rect.x, y: iframe.getBoundingClientRect().y + rect.y,
            right: iframe.getBoundingClientRect().x + rect.right, bottom: iframe.getBoundingClientRect().y + rect.bottom,
            width: rect.width, height: rect.height };
        });
        return { running: iframe.contentWindow.__game.S.running, appHeight: app.getBoundingClientRect().height,
          appStyleHeight: iframe.contentWindow.getComputedStyle(app).height,
          appVariable: iframe.contentDocument.documentElement.style.getPropertyValue("--app-height"),
          iframeHeight: iframe.clientHeight, pageScrollHeight: document.documentElement.scrollHeight,
          buttons, viewportHeight: window.innerHeight, viewportWidth: window.innerWidth,
          childInnerHeight: iframe.contentWindow.innerHeight,
          childVisualHeight: iframe.contentWindow.visualViewport?.height };
      });
      assert.equal(result.running, true, `game reset at ${width}x${height}`);
      assert.ok(result.appHeight <= result.iframeHeight + 1, `app exceeds iframe at ${width}x${height}: ${JSON.stringify(result)}`);
      assert.equal(result.pageScrollHeight, height, `page scrolls at ${width}x${height}`);
      for (const button of result.buttons) {
        assert.ok(button.width >= 48 && button.height >= 48, `touch target too small at ${width}x${height}`);
        assert.ok(button.x >= 0 && button.right <= width, `horizontal clipping at ${width}x${height}`);
        assert.ok(button.y >= 0 && button.bottom <= height, `vertical clipping at ${width}x${height}`);
      }
    }

    await page.setViewportSize({ width: 800, height: 1280 });
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(screenshots, "after-portrait-800x1280.png") });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(screenshots, "after-landscape-1280x800.png") });
  } finally {
    await browser.close();
  }
});
