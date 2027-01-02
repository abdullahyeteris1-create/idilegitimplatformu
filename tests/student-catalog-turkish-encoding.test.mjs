import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { buildPreviewExerciseGroups } from "../src/components/exercises-preview/exercisePreviewGroups.ts";

const sourceFiles = [
  "../src/components/exercises-preview/CategoryCards.tsx",
  "../src/components/exercises-preview/ExerciseGroupPanel.tsx",
  "../src/components/catalog-appearance/AppearancePicker.tsx",
  "../src/components/catalog-appearance/StudentCatalogAppearance.tsx",
  "../src/components/catalog-appearance/shared.tsx",
  "../src/components/catalog-appearance/DynamicCatalog.tsx",
  "../src/components/catalog-appearance/ModernCatalog.tsx",
  "../src/components/catalog-appearance/ExplorationCatalog.tsx",
];

const mojibake = /(?:Ã[\u0080-\u00bf]|Ä[\u0080-\u00bf]|Å[\u0080-\u00bf]|Â[\u0080-\u00bf]|ï¿½|â€|â–|â†|ğŸ)/u;

test("all student catalog categories and exercise cards contain readable Turkish text", () => {
  const groups = buildPreviewExerciseGroups(true);
  assert.deepEqual(groups.map(({ id }) => id).sort(), [
    "eye", "brain-exercises", "attention", "focus", "word-games", "fluency", "memory", "assessment", "paragraph-exercises",
  ].sort());

  for (const group of groups) {
    for (const [label, value] of [["category title", group.title], ["category description", group.description]]) {
      assert.doesNotMatch(value, mojibake, `${group.id} ${label}: ${value}`);
    }
    assert.ok(group.exercises.length > 0, `${group.id} should render its available cards`);
    for (const exercise of group.exercises) {
      for (const [label, value] of [["exercise title", exercise.title], ["exercise description", exercise.description], ...exercise.tags.map((tag) => ["exercise tag", tag])]) {
        assert.doesNotMatch(value, mojibake, `${group.id}/${exercise.slug} ${label}: ${value}`);
      }
    }
  }
});

test("classic and selectable catalog views keep UTF-8 labels and entry arrows", async () => {
  const categories = await readFile(new URL(sourceFiles[0], import.meta.url), "utf8");
  assert.match(categories, /group\.exercises\.length} çalışma/);
  assert.match(categories, /Görüntüle/);
  assert.match(categories, /<Icon name="arrow" \/>/);
  assert.doesNotMatch(categories, mojibake);

  const panel = await readFile(new URL(sourceFiles[1], import.meta.url), "utf8");
  assert.match(panel, /Çalışmaya Başla/);
  assert.match(panel, /group\.exercises\.length} çalışma/);
  assert.match(panel, /<Icon name="arrow" \/>/);
  assert.doesNotMatch(panel, mojibake);

  for (const file of sourceFiles) {
    const bytes = await readFile(new URL(file, import.meta.url));
    const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    assert.doesNotMatch(source, mojibake, file);
  }
});
