import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright";

const root = process.cwd();
const html = await readFile(path.join(root, "src/exercise-assets/kelime-yarisi.html"), "utf8");
const host = await readFile(path.join(root, "src/app/egzersizler/kelime-yarisi/WordRaceExerciseClient.tsx"), "utf8");
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;

async function openGame(browser, viewport = { width: 1280, height: 800 }) {
  const page = await browser.newPage({ viewport });
  await page.setContent(html);
  await page.waitForFunction(() => window.__game);
  await page.evaluate(() => {
    window.__navigationMessages = [];
    window.addEventListener("message", (event) => {
      if (event.source === window) window.__navigationMessages.push(event.data);
    });
  });
  return page;
}

test("duraklatma ve sonuç ekranındaki dönüş butonları egzersiz rotasına mesaj gönderir", async () => {
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    const pausePage = await openGame(browser);
    await pausePage.evaluate(() => {
      window.__game.startGame(5);
      window.__game.S.carTransitionTimer = window.setTimeout(() => {}, 60000);
      window.__game.S.bannerId = window.setTimeout(() => {}, 60000);
      window.__game.S.scorePulseTimer = window.setTimeout(() => {}, 60000);
      const media = document.createElement("audio");
      media.id = "navigation-audio-cleanup";
      document.body.appendChild(media);
      window.__navigationAudio = media;
    });
    await pausePage.locator("#btnPause").click();
    await assert.doesNotReject(() => pausePage.waitForFunction(() => !document.querySelector("#veilPause").classList.contains("hidden")));
    await pausePage.locator("#btnReturnToExercisesPause").click();
    await pausePage.waitForFunction(() => window.__navigationMessages.length > 0);
    const pauseState = await pausePage.evaluate(() => ({
      messages: window.__navigationMessages,
      finished: window.__game.S.finished,
      over: window.__game.S.over,
      running: window.__game.S.running,
      frame: window.__game.S.animationFrameId,
      timers: [window.__game.S.carTransitionTimer, window.__game.S.bannerId, window.__game.S.scorePulseTimer],
      audioPaused: window.__navigationAudio.paused,
    }));
    assert.deepEqual(pauseState.messages, [{ source: "idil-word-race", type: "return-to-exercises" }]);
    assert.equal(pauseState.finished, false, "leaving a paused game must not finalize it");
    assert.equal(pauseState.over, false);
    assert.equal(pauseState.running, false);
    assert.equal(pauseState.frame, null);
    assert.deepEqual(pauseState.timers, [null, null, null]);
    assert.equal(pauseState.audioPaused, true);
    await pausePage.close();

    const resultPage = await openGame(browser);
    await resultPage.evaluate(() => {
      window.__game.startGame(1);
      window.__game.S.score = 25;
      window.__game.S.right = 3;
      window.__game.S.wrong = 1;
      window.__game.finish();
      window.__navigationMessages = [];
    });
    assert.equal(await resultPage.locator("#ovScore").textContent(), "25");
    assert.equal(await resultPage.locator("#ovRight").textContent(), "3");
    assert.equal(await resultPage.locator("#ovWrong").textContent(), "1");
    await resultPage.locator("#btnReturnToExercisesResult").click();
    await resultPage.waitForFunction(() => window.__navigationMessages.length > 0);
    const resultState = await resultPage.evaluate(() => ({
      messages: window.__navigationMessages,
      finished: window.__game.S.finished,
      over: window.__game.S.over,
      reason: window.__game.S.endReason,
      score: window.__game.S.score,
      right: window.__game.S.right,
      wrong: window.__game.S.wrong,
      againVisible: !document.querySelector("#btnAgain").hidden,
    }));
    assert.deepEqual(resultState.messages, [{ source: "idil-word-race", type: "return-to-exercises" }]);
    assert.equal(resultState.finished, true);
    assert.equal(resultState.over, true);
    assert.equal(resultState.reason, "manual");
    assert.deepEqual([resultState.score, resultState.right, resultState.wrong], [25, 3, 1]);
    assert.equal(resultState.againVisible, true, "existing result action remains available");
    await resultPage.close();

    assert.match(host, /data\.type === "return-to-exercises"[\s\S]*?router\.push\("\/egzersizler"\)/,
      "the trusted game iframe message must navigate the host to /egzersizler");
  } finally {
    await browser.close();
  }
});

test("Devam Et, turu bitirme seçeneği ve iki dönüş butonu tüm ekranlarda görünür ve tıklanabilir", async () => {
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 800, height: 1280 },
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
    ]) {
      const page = await openGame(browser, viewport);
      await page.evaluate(() => window.__game.startGame(1));
      await page.locator("#btnPause").click();
      for (const id of ["btnResume", "btnFinish", "btnReturnToExercisesPause"]) {
        const button = await page.locator(`#${id}`).evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
        });
        assert.ok(button.left >= 0 && button.right <= viewport.width, `${id} horizontally clipped at ${viewport.width}x${viewport.height}`);
        assert.ok(button.top >= 0 && button.bottom <= viewport.height, `${id} vertically clipped at ${viewport.width}x${viewport.height}`);
        assert.ok(button.width >= 48 && button.height >= 48, `${id} touch target too small at ${viewport.width}x${viewport.height}`);
      }
      await page.locator("#btnResume").click();
      await page.evaluate(() => window.__game.finish());
      const resultButton = await page.locator("#btnReturnToExercisesResult").evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
      });
      assert.ok(resultButton.left >= 0 && resultButton.right <= viewport.width, `result button horizontally clipped at ${viewport.width}x${viewport.height}`);
      assert.ok(resultButton.top >= 0 && resultButton.bottom <= viewport.height, `result button vertically clipped at ${viewport.width}x${viewport.height}`);
      assert.ok(resultButton.width >= 48 && resultButton.height >= 48, `result button touch target too small at ${viewport.width}x${viewport.height}`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
