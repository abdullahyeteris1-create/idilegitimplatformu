import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { CATEGORY_EXERCISE_SLUGS, PREVIEW_EXERCISE_GROUPS } from "../src/components/exercises-preview/exercisePreviewGroups.ts";
import { categories } from "../src/components/student-panel-preview/data.ts";

const slug = "dikkat-dedektifi";

test("Dikkat Dedektifi yalnızca mevcut Odaklanma kategorisinde görünür", () => {
  assert.ok(CATEGORY_EXERCISE_SLUGS.focus.includes(slug));
  assert.equal(CATEGORY_EXERCISE_SLUGS.attention.includes(slug), false);
  assert.equal(Object.values(CATEGORY_EXERCISE_SLUGS).flat().filter((item) => item === slug).length, 1);

  const cards = PREVIEW_EXERCISE_GROUPS.flatMap((group) =>
    group.exercises.filter((exercise) => exercise.slug === slug).map((exercise) => ({ group, exercise })),
  );
  assert.equal(cards.length, 1);
  assert.equal(cards[0].group.id, "focus");
  assert.equal(cards[0].exercise.title, "Dikkat Dedektifi");
  assert.equal(cards[0].exercise.href, "/egzersizler/dikkat-dedektifi");
  assert.match(cards[0].exercise.description, /Beş oyun modunda/);
  assert.equal(cards[0].exercise.image, "/dikkat-dedektifi/art/hero-gold.svg");
  assert.equal(cards[0].exercise.premium, true);

  const focusCategory = categories.find((category) => category.id === "focus");
  assert.equal(focusCategory?.title, "Odaklanma");
  assert.equal(focusCategory?.href, "/egzersizler?category=focus");
});

test("Classic katalog da premium kartı yalnızca focus grubunda tutar", async () => {
  const center = await readFile(new URL("../src/app/egzersizler/ExercisesCenterClient.tsx", import.meta.url), "utf8");
  const attentionStart = center.indexOf('id: "attention"');
  const focusStart = center.indexOf('id: "focus"');
  const nextGroupStart = center.indexOf('id: "word-games"', focusStart);
  assert.ok(attentionStart >= 0 && focusStart > attentionStart && nextGroupStart > focusStart);

  const attentionGroup = center.slice(attentionStart, focusStart);
  const focusGroup = center.slice(focusStart, nextGroupStart);
  assert.equal((center.match(/title: "Dikkat Dedektifi"/g) ?? []).length, 1);
  assert.doesNotMatch(attentionGroup, /Dikkat Dedektifi/);
  assert.match(focusGroup, /title: "Dikkat Dedektifi"/);
  assert.match(focusGroup, /image: "\/dikkat-dedektifi\/art\/hero-gold\.svg"/);
  assert.match(focusGroup, /premium: true/);
  assert.match(center, /Beş oyun modunda karakter tablolarını/);
  assert.doesNotMatch(center, /BeÅ|GÃ|Oyuna BaÅ/);
  assert.match(center, /Çalışmaya Başla <ArrowRight/);
  const app = await readFile(new URL("../src/dikkat-dedektifi/App.tsx", import.meta.url), "utf8");
  assert.match(app, /egzersizler\?category=focus/);
});

test("Dikkat Dedektifi katalog bağlantısı standart kart içeriğini ve Odaklanma etiketini kullanır", async () => {
  const panel = await readFile(new URL("../src/components/exercises-preview/ExerciseGroupPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /exercise\.slug === "dikkat-dedektifi"/);
  assert.match(panel, /group\.title/);
  assert.match(panel, /Icon name="arrow"/);
  const detectiveStart = panel.indexOf('exercise.slug === "dikkat-dedektifi"');
  const genericStart = panel.indexOf("          ) : (", detectiveStart);
  const detectiveCard = panel.slice(detectiveStart, genericStart);
  assert.doesNotMatch(detectiveCard, /exercise\.description|detective-modes|Oyuna Ba/);
  assert.match(detectiveCard, /exerciseCardCover/);
  assert.match(detectiveCard, /group\.title/);
  assert.match(detectiveCard, /Icon name="arrow"/);
});

test("Dikkat Dedektifi çıkış onayı ve sonuç kaydı mevcut idempotent akışı kullanır", async () => {
  const game = await readFile(new URL("../src/dikkat-dedektifi/components/game/Game.tsx", import.meta.url), "utf8");
  const app = await readFile(new URL("../src/dikkat-dedektifi/App.tsx", import.meta.url), "utf8");
  assert.match(game, /Bitir ve Egzersizlere Dön/);
  assert.match(game, /Devam Et/);
  assert.match(game, /dispatch\(\{type:'END'\}\);onExit\(\)/);
  assert.match(app, /s\.phase!=='gameResult'\|\|!s\.records\.length/);
  assert.match(app, /submissionKey:`dikkat-dedektifi-\$\{session\.id\}`/);
});


test("catalog cards use standard layouts, UTF-8 labels, and SVG entry arrows in every view", async () => {
  const shared = await readFile(new URL("../src/components/catalog-appearance/shared.tsx", import.meta.url), "utf8");
  assert.match(shared, /<Play size=\{16\}/);
  assert.match(shared, /group\.title/);
  assert.doesNotMatch(shared, /store-detective|detective-modes|detective-flag|G\\u00D6RSEL D\\u0130KKAT/);
  assert.doesNotMatch(shared, /â†|â–¶/);
  assert.match(shared, /\\u00C7al\\u0131\\u015Fmaya ba\\u015Fla/);
  const classic = await readFile(new URL("../src/components/exercises-preview/ExerciseGroupPanel.tsx", import.meta.url), "utf8");
  const detectiveStart = classic.indexOf('exercise.slug === "dikkat-dedektifi"');
  const detective = classic.slice(detectiveStart, classic.indexOf("          ) : (", detectiveStart));
  assert.match(detective, /exerciseCardCover/);
  assert.match(detective, /exerciseCardHead/);
  assert.match(detective, /<h4>\{exercise.title\}<\/h4>/);
  assert.match(detective, /Icon name="arrow"/);
  assert.doesNotMatch(detective, /exercise.description|detective-modes|Çalışmaya Başla/);
  const css = await readFile(new URL("../src/components/exercises-preview/exercises-preview.module.css", import.meta.url), "utf8");
  assert.match(css, /\.detectiveCard\{[^}]*height:100%/);
});
