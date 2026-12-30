import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const chromePath = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const out = "previews/dikkat-dedektifi-revision";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: chromePath, headless: true });
const errors = [];
const viewports = [
  [768,1024],[1024,768],[820,1180],[1180,820],[1024,1366],[1366,1024],
  [800,1280],[1280,800],[390,844],[844,390],[1366,768],[1920,1080],
];
const modes = ["count", "mark", "odd", "double", "memory"];
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  await page.route("**/api/student/session-status", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }));
  await page.route("**/api/student/results", (route) => route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ result: { id: "preview-result", studentId: "student-dikkat-preview", exerciseType: "dikkat-dedektifi", exerciseTitle: "Dikkat Dedektifi", score: 0, successRate: 0, correctCount: 0, wrongCount: 0, durationSeconds: 0, date: new Date().toISOString() } }) }));
  await page.addInitScript(() => localStorage.setItem("idil-current-student", JSON.stringify({ id: "student-dikkat-preview", name: "Önizleme Öğrencisi" })));

  await page.goto("http://localhost:3000/egzersizler?category=focus", { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: /Dikkat Dedektifi çalışmasını aç/ }).waitFor();
  assert.equal(await page.getByRole("link", { name: /Dikkat Dedektifi çalışmasını aç/ }).count(), 1);
  const cardSize = await page.getByRole("link", { name: /Dikkat Dedektifi çalışmasını aç/ }).evaluate((el) => ({ height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width }));
  assert.ok(cardSize.height <= 260, `catalog card should use standard height (${cardSize.height}px)`);
  await page.screenshot({ path: `${out}/catalog-focus.png`, fullPage: true });

  if (process.env.RESULT_ONLY !== "1") for (const [width, height] of viewports) {
    for (const mode of modes) {
      await page.setViewportSize({ width, height });
      await page.evaluate(({ mode: selectedMode }) => localStorage.setItem("idil-dikkat-dedektifi-v1:student-dikkat-preview", JSON.stringify({ version: 1, settings: { mode: selectedMode, level: 2, category: "mixed-text", rounds: 5, autoLevel: true, timed: true, seconds: 0, lives: 3, practice: false, sound: false, effectsVolume: .4, countdownSound: true, music: false, musicVolume: .1, theme: "gold", font: "standard", showCount: true, answer: "choices", doubleMethod: "count", memorySeconds: 8, memoryAdvanced: false, memoryRegions: false, seed: `pw-${selectedMode}`, modeLimits: { count: {}, mark: {}, odd: {}, double: {}, memory: {} } }, sessions: [] })), { mode });
      await page.goto("http://localhost:3000/egzersizler/dikkat-dedektifi/oyun", { waitUntil: "domcontentloaded" });
      await page.locator(".board-panel").waitFor({ timeout: 12000 });
      await page.locator(".board").waitFor({ timeout: 12000 });
      await page.locator(".board-overlay").waitFor({ state: "hidden", timeout: 12000 });
      await page.getByRole("button", { name: "Bitir ve Egzersizlere Dön" }).waitFor();
      const state = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        timer: !!document.querySelector(".time-chip"),
        board: !!document.querySelector(".board"),
        answer: !!document.querySelector(".answers-panel"),
        exit: !!document.querySelector(".exit-game-button"),
        boardText: document.querySelector(".board")?.textContent,
        bounds: Object.fromEntries([".time-chip", ".board-panel", ".answers-panel", ".exit-game-button"].map((selector) => { const el = document.querySelector(selector); const r = el?.getBoundingClientRect(); return [selector, r ? { top:r.top, bottom:r.bottom, left:r.left, right:r.right, width:r.width, height:r.height } : null]; })),
      }));
      assert.equal(state.overflow, false, `${mode} ${width}x${height} horizontal overflow`);
      assert.ok(state.timer && state.board && state.answer && state.exit, `${mode} ${width}x${height} must show core controls`);
      if (width >= 768) for (const selector of [".time-chip", ".board-panel", ".answers-panel", ".exit-game-button"]) assert.ok(state.bounds[selector]?.bottom <= height + 1, `${selector} must remain visible at ${width}x${height}: ${JSON.stringify(state.bounds[selector])}`);
      if (width === 1366 && height === 768 && mode === "count") await page.screenshot({ path: `${out}/game-desktop.png`, fullPage: true });
      if (width === 1180 && height === 820 && mode === "count") await page.screenshot({ path: `${out}/game-tablet-landscape.png`, fullPage: true });
      if (width === 820 && height === 1180 && mode === "count") await page.screenshot({ path: `${out}/game-tablet-portrait.png`, fullPage: true });
      if (width === 390 && height === 844 && mode === "count") await page.screenshot({ path: `${out}/game-phone.png`, fullPage: true });
      if (width === 1180 && height === 820 && mode === "count") {
        const before = state.boardText;
        await page.setViewportSize({ width: 820, height: 1180 });
        assert.equal(await page.locator(".board").textContent(), before, "board content must remain stable after orientation change");
        await page.getByRole("button", { name: "Bitir ve Egzersizlere Dön" }).click();
        await page.getByRole("dialog", { name: "Egzersizlere dönmek istiyor musun?" }).waitFor();
        await page.screenshot({ path: `${out}/exit-confirm.png`, fullPage: true });
        await page.getByRole("button", { name: "Devam Et", exact: true }).click();
      }
    }
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.evaluate(() => localStorage.setItem("idil-dikkat-dedektifi-v1:student-dikkat-preview", JSON.stringify({ version: 1, settings: { mode: "count", level: 1, category: "letters", rounds: 5, autoLevel: false, timed: false, seconds: 0, lives: 3, practice: false, sound: false, effectsVolume: .4, countdownSound: true, music: false, musicVolume: .1, theme: "gold", font: "standard", showCount: true, answer: "choices", doubleMethod: "count", memorySeconds: 8, memoryAdvanced: false, memoryRegions: false, seed: "pw-result", modeLimits: { count: {}, mark: {}, odd: {}, double: {}, memory: {} } }, sessions: [] })));
  await page.goto("http://localhost:3000/egzersizler/dikkat-dedektifi/oyun", { waitUntil: "domcontentloaded" });
  for (let round = 0; round < 5; round += 1) {
    await page.locator(".choice-grid button").first().waitFor({ timeout: 12000 });
    await page.locator(".board-overlay").waitFor({ state: "visible", timeout: 12000 });
    await page.locator(".board-overlay").waitFor({ state: "hidden", timeout: 12000 });
    await page.locator(".choice-grid button").first().click();
    if (await page.locator(".answer-submit").count()) {
      await page.locator(".choice-grid button").first().click();
      await page.locator(".answer-submit").click();
    }
    await page.locator(".round-result").waitFor({ timeout: 5000 });
    await page.locator(".round-result button").click();
  }
  await page.locator(".results-page").waitFor({ timeout: 5000 });
  await page.getByRole("heading", { name: /Harika bir keşifti|Her keşif seni geliştirir/ }).waitFor();
  await page.screenshot({ path: `${out}/results.png`, fullPage: true });
  assert.deepEqual(errors, []);
  console.log(`PASS: ${modes.length} modes x ${viewports.length} viewports (60 layout cases), category card, orientation stability; screenshots: ${out}`);
} finally { await browser.close(); }
