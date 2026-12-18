import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const gamePath = "/exercise-visuals/parca-dedektifi/game.html";
const artifacts = "artifacts/parca-dedektifi";

async function openGame(page, viewport, screenshotName) {
  await page.setViewportSize(viewport);
  await page.goto(gamePath);
  await expect(page.locator("#galleryCount")).toContainText("61 görsel");
  if (screenshotName) {
    await mkdir(artifacts, { recursive: true });
    await page.screenshot({ path: `${artifacts}/${screenshotName}`, fullPage: true });
  }
}

async function start(page, mode = "swap", pieces = 4) {
  await page.locator("#mode").selectOption(mode);
  const levels = [4, 9, 16, 25, 36, 49, 64, 81, 100, 144, 225, 400];
  await page.locator(".level").nth(levels.indexOf(pieces)).click();
  await page.locator("#start").click();
  await expect(page.locator("#game")).toBeVisible();
  await expect(page.locator("#boardCanvas")).toBeVisible();
  await expect.poll(async () => page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem("idil-puzzle-v1:guest:session") || "null");
    return session?.state?.order?.length ?? 0;
  })).toBe(pieces);
}

async function sessionState(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("idil-puzzle-v1:guest:session")));
}

async function solveCurrentPuzzle(page, mode) {
  if (mode === "swap") {
    const order = [...(await sessionState(page)).state.order];
    const plan = [];
    for (let slot = 0; slot < 4; slot++) {
      if (order[slot] === slot) continue;
      const source = order.indexOf(slot);
      plan.push([slot, source]);
      [order[slot], order[source]] = [order[source], order[slot]];
    }
    for (const [slot, source] of plan) {
      await page.locator(`[data-slot="${slot}"]`).click();
      await page.locator(`[data-slot="${source}"]`).click();
    }
    return;
  }
  if (mode === "rotate") {
    const rotations = [...(await sessionState(page)).state.rotation];
    for (let slot = 0; slot < 4; slot++) {
      const turnsToUpright = (4 - rotations[slot]) % 4;
      for (let turn = 0; turn < turnsToUpright; turn++) {
        await page.locator(`[data-slot="${slot}"]`).click();
      }
    }
    return;
  }

  // Breadth first search is tiny for the 2×2 slide board and guarantees a legal solve path.
  const initial = (await sessionState(page)).state.order;
  const key = (order) => order.join(",");
  const queue = [{ order: initial, moves: [] }];
  const visited = new Set([key(initial)]);
  let plan;
  while (queue.length) {
    const current = queue.shift();
    if (current.order.every((v, i) => v === i)) { plan = current.moves; break; }
    const blank = current.order.indexOf(3);
    const row = Math.floor(blank / 2), col = blank % 2;
    const neighbors = [row > 0 ? blank - 2 : -1, col < 1 ? blank + 1 : -1, row < 1 ? blank + 2 : -1, col > 0 ? blank - 1 : -1].filter((v) => v >= 0);
    for (const tile of neighbors) {
      const order = [...current.order];
      [order[blank], order[tile]] = [order[tile], order[blank]];
      if (visited.has(key(order))) continue;
      visited.add(key(order));
      queue.push({ order, moves: [...current.moves, tile] });
    }
  }
  expect(plan, "slide puzzle must have a solvable path").toBeDefined();
  for (const tile of plan) await page.locator(`[data-slot="${tile}"]`).click();
}

test("galeri 61 görsel/10 kategori içerir, filtreleme ve sayfalama çalışır", async ({ page }) => {
  await openGame(page, { width: 1366, height: 768 }, "desktop-1366x768.png");
  await expect(page.locator("#categories .chip")).toHaveCount(11); // Tümü + 10 kategori
  await expect(page.locator("#styles")).toContainText("İllüstrasyon · 25");
  await expect(page.locator("#styles")).toContainText("Gerçekçi · 36");
  await page.getByRole("button", { name: "Hayvanlar", exact: true }).click();
  await expect(page.locator("#gallery .image-card").first()).toContainText("Hayvanlar");
  await page.getByRole("button", { name: /Tümü/ }).last().click();
  await page.locator("#search").fill("Tramvay");
  await expect(page.locator("#gallery .image-card")).toHaveCount(1);
  await page.locator("#search").clear();
  await page.locator("#nextPage").click();
  await expect(page.locator("#pageLabel")).toContainText("2 / 7");
});

for (const mode of ["swap", "rotate", "slide"]) {
  test(`${mode} modu yasal hamlelerle tamamlanır ve sonuç geçmişe yazılır`, async ({ page }) => {
    await openGame(page, { width: 1366, height: 768 });
    await start(page, mode);
    await page.evaluate(() => { window.__completion = null; window.addEventListener("parca-dedektifi:completed", (event) => { window.__completion = event.detail; }); });
    await solveCurrentPuzzle(page, mode);
    await expect(page.locator("#modal")).toBeVisible();
    await expect(page.locator("#modalTitle")).toContainText("Tebrikler");
    await expect.poll(() => page.evaluate(() => window.__completion?.completedPercent)).toBe(100);
    const completion = await page.evaluate(() => window.__completion);
    expect(completion).toMatchObject({ mode, pieces: 4, completedPercent: 100 });
    await page.locator("#returnGallery").click();
    await expect(page.locator("#completedCount")).toContainText("1 tamamlandı");
    await page.locator("#historyBtn").click();
    await expect(page.locator("#historyList")).toContainText("4 parça");
  });
}

test("referans pointerup/cancel ile gizlenir; ipucu ve yarım oyun devam eder", async ({ page }) => {
  await openGame(page, { width: 1024, height: 768 }, "tablet-1024x768.png");
  await start(page);
  await page.locator("#hintBtn").click();
  await expect(page.locator("#hintCount")).toHaveText("1");
  const hold = page.locator("#refHold");
  const box = await hold.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.locator("#gameThumb")).toBeVisible();
  await page.mouse.up();
  await expect(page.locator("#gameThumb")).toBeHidden();
  await page.locator("#refBtn").dispatchEvent("pointerdown", { pointerId: 77, button: 0, isPrimary: true });
  await expect(page.locator("#refOverlay")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 77, isPrimary: true })));
  await expect(page.locator("#refOverlay")).toBeHidden();
  await page.locator("#back").click();
  await expect(page.locator("#resume")).toBeVisible();
  await page.locator("#resume").click();
  await expect(page.locator("#game")).toBeVisible();
  await page.locator("#refAlwaysGame").check();
  await expect(page.locator("#gameThumb")).toBeVisible();
});

test("görsel yükleme ve mevcut oynanan görsel tekrarını önleme çalışır", async ({ page }) => {
  await openGame(page, { width: 390, height: 844 }, "mobile-390x844.png");
  await page.locator("#upload").setInputFiles({
    name: "test-gorseli.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2ioAAAAASUVORK5CYII=", "base64"),
  });
  await expect(page.locator("#gallery .image-card")).toContainText("test-gorseli");
  await page.locator("#mode").selectOption("swap");
  await page.locator(".level").nth(0).click();
  await page.locator("#start").click();
  await expect(page.locator("#game")).toBeVisible();
  await solveCurrentPuzzle(page, "swap");
  await expect(page.locator("#modal")).toBeVisible();
  const completedTitle = await page.locator("#gameName").textContent();
  await page.locator("#returnGallery").click();
  await page.locator("#styles .style-chip").first().click();
  await page.getByRole("button", { name: "Tümü", exact: true }).click();
  await page.locator("#randomBtn").click();
  const afterRandom = await page.locator("#selectedName").textContent();
  expect(afterRandom).not.toBe(completedTitle);
});

test("masaüstü, iPad ve Android tablet yerleşimleri görüntülenebilir", async ({ browser }) => {
  const layouts = [
    { name: "desktop-1920x1080.png", width: 1920, height: 1080, dpr: 1, mobile: false },
    { name: "ipad-768x1024.png", width: 768, height: 1024, dpr: 2, mobile: true },
    { name: "android-tablet-1280x800.png", width: 1280, height: 800, dpr: 1.5, mobile: true },
  ];
  await mkdir(artifacts, { recursive: true });
  for (const layout of layouts) {
    const context = await browser.newContext({
      viewport: { width: layout.width, height: layout.height },
      deviceScaleFactor: layout.dpr,
      isMobile: layout.mobile,
      hasTouch: layout.mobile,
    });
    const devicePage = await context.newPage();
    await devicePage.goto(`http://127.0.0.1:3131${gamePath}`);
    await expect(devicePage.locator("#galleryCount")).toContainText("61 görsel");
    await devicePage.screenshot({ path: `${artifacts}/${layout.name}`, fullPage: true });
    await start(devicePage, "swap", 25);
    await devicePage.screenshot({ path: `${artifacts}/game-${layout.name}`, fullPage: true });
    const overflow = await devicePage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow, `${layout.width}x${layout.height} should not have horizontal page overflow`).toBe(false);
    await context.close();
  }
});

test("telefon yerleşiminde 25 parçalı oyun açılır ve yatay taşma olmaz", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  await phone.goto(`http://127.0.0.1:3131${gamePath}`);
  await expect(phone.locator("#galleryCount")).toContainText("61 görsel");
  await start(phone, "swap", 25);
  const overflow = await phone.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  await context.close();
});

test("kritik parça seviyelerinde tarayıcı emülasyon performansı ölçülür", async ({ page }) => {
  await openGame(page, { width: 1920, height: 1080 });
  const measurements = [];
  for (const pieces of [9, 25, 64, 100, 225, 400]) {
    await start(page, "swap", pieces);
    const metrics = await page.evaluate(async () => {
      const imageStarted = performance.now();
      await new Promise((resolve) => {
        const image = document.querySelector("#gameThumb");
        if (image.complete && image.naturalWidth) resolve();
        else { image.addEventListener("load", resolve, { once: true }); image.addEventListener("error", resolve, { once: true }); }
      });
      const imageLoadMs = performance.now() - imageStarted;
      const frames = [];
      let last = performance.now();
      await new Promise((resolve) => {
        const end = performance.now() + 1000;
        const frame = (now) => { frames.push(now - last); last = now; if (now < end) requestAnimationFrame(frame); else resolve(); };
        requestAnimationFrame(frame);
      });
      const sorted = [...frames].sort((a, b) => a - b);
      const medianFrameMs = sorted[Math.floor(sorted.length / 2)] ?? null;
      const memoryMb = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null;
      const started = performance.now();
      document.querySelector('[data-slot="0"]').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, isPrimary: true }));
      document.querySelector('[data-slot="0"]').click();
      const interactionMs = +(performance.now() - started).toFixed(2);
      return { rafFps: +(frames.length / 1).toFixed(1), medianFrameMs: medianFrameMs && +medianFrameMs.toFixed(2), memoryMb, imageLoadMs: +imageLoadMs.toFixed(1), interactionMs };
    });
    measurements.push({ pieces, ...metrics });
    await page.locator("#back").click();
  }
  await mkdir(artifacts, { recursive: true });
  console.log(`PARCA_PERFORMANCE ${JSON.stringify(measurements)}`);
  expect(measurements).toHaveLength(6);
});
