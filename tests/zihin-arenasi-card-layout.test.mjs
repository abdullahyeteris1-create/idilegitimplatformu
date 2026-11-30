import assert from "node:assert/strict";
import test from "node:test";
import { ARENA_CARD_BASE_FONT_PX, ARENA_CARD_MIN_FONT_PX, layoutArenaCard } from "../src/lib/zihin-arenasi/card-layout.ts";
import { WORLD } from "../src/lib/zihin-arenasi/neon-city.ts";

const samples = [
  ["Hedef Kelime", "SÜRDÜRÜLEBİLİRLİK"],
  ["Hafıza Avı", "KARAKTERLEŞTİRME"],
  ["Sıralı Hafıza", "İSTİKLÂL"],
  ["Dikkat Tuzağı", "İ1O0S5Z28"],
  ["Dikkat Tuzağı", "001010101101010"],
];

function measuredWidth(text, monospaced) {
  return [...text].reduce((sum, char) => sum + (monospaced ? 10 : "İŞĞM".includes(char) ? 11 : 9), 0);
}

test("four mode card labels fit readable centered layouts on phone, tablet, and desktop viewports", () => {
  for (const [width, height] of [[320, 568], [390, 844], [768, 900], [1440, 1000]]) {
    const zoom = Math.max(width / WORLD.width, height / WORLD.height);
    for (const [mode, text] of samples) {
      const layout = layoutArenaCard(measuredWidth(text, mode === "Dikkat Tuzağı") / zoom, zoom, width);
      assert.ok(layout.fontSize * zoom >= ARENA_CARD_MIN_FONT_PX - 0.01, `${mode}/${width}: minimum font`);
      assert.ok(layout.fontSize * zoom <= ARENA_CARD_BASE_FONT_PX + 0.01, `${mode}/${width}: base font`);
      assert.ok(layout.width >= layout.textWidth + layout.padding - 0.01, `${mode}/${width}: no clipping or dot collision`);
      assert.ok(layout.padding * zoom >= 48, `${mode}/${width}: decorative safe area`);
    }
  }
  assert.equal(ARENA_CARD_BASE_FONT_PX, 18);
});

test("short labels retain compact cards while long labels grow within a controlled width", () => {
  const zoom = 0.8;
  const short = layoutArenaCard(measuredWidth("KİRAZ", false) / zoom, zoom, 1440);
  const long = layoutArenaCard(measuredWidth("ULUSLARARASILAŞTIRAMADIKLARIMIZDAN", false) / zoom, zoom, 1440);
  assert.ok(short.width < long.width);
  assert.ok(long.width * zoom < 340);
  assert.ok(long.fontSize * zoom >= ARENA_CARD_MIN_FONT_PX);
});
