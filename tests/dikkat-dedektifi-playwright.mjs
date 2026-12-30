import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const chromePath = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const out = "previews/dikkat-dedektifi";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: chromePath, headless: true });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  await page.route("**/api/student/session-status", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }));
  await page.route("**/api/student/results", (route) => route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ result: { id: "preview-result", studentId: "student-dikkat-preview", exerciseType: "dikkat-dedektifi", exerciseTitle: "Dikkat Dedektifi", score: 0, successRate: 0, correctCount: 0, wrongCount: 0, durationSeconds: 0, date: new Date().toISOString() } }) }));
  await page.addInitScript(() => localStorage.setItem("idil-current-student", JSON.stringify({ id: "student-dikkat-preview", name: "Önizleme Öğrencisi" })));

  await page.goto("http://localhost:3000/egzersizler?category=attention", { waitUntil: "networkidle" });
  assert.match(await page.locator("body").innerText(), /Dikkat Dedektifi/);
  await page.screenshot({ path: `${out}/student-catalog-desktop.png`, fullPage: true });

  const modes = ["count", "mark", "odd", "double", "memory"];
  for (const mode of modes) {
    await page.addInitScript((selectedMode) => localStorage.setItem("idil-dikkat-dedektifi-v1:student-dikkat-preview", JSON.stringify({ version: 1, settings: { mode: selectedMode, level: 10, category: "mixed", rounds: 5, autoLevel: true, timed: true, seconds: 0, lives: 3, practice: false, sound: false, music: false, theme: "gold", font: "standard", showCount: true, answer: "choices", doubleMethod: "count", memorySeconds: 8, memoryAdvanced: true, memoryRegions: false, seed: `pw-${selectedMode}`, modeLimits: { count: {}, mark: {}, odd: {}, double: {}, memory: {} } }, sessions: [] })), mode);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("http://localhost:3000/egzersizler/dikkat-dedektifi/oyun", { waitUntil: "networkidle" });
    await page.locator(".board-panel").waitFor({ timeout: 10000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, `${mode} should not overflow desktop`);
    if (mode === "count") await page.screenshot({ path: `${out}/game-desktop.png`, fullPage: true });
  }

  for (const [name, viewport] of [["tablet", { width: 820, height: 1180 }], ["phone", { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport);
    await page.goto("http://localhost:3000/egzersizler/dikkat-dedektifi/oyun", { waitUntil: "networkidle" });
    await page.locator(".board-panel").waitFor({ timeout: 10000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, `${name} should not overflow`);
    await page.screenshot({ path: `${out}/game-${name}.png`, fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log("PASS: premium catalog, all five game modes, desktop/tablet/phone layouts; screenshots: " + out);
} finally {
  await browser.close();
}
