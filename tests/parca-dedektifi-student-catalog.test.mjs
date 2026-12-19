import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { CATEGORY_EXERCISE_SLUGS, PREVIEW_EXERCISE_GROUPS } from "../src/components/exercises-preview/exercisePreviewGroups.ts";
import { ASSIGNMENT_EXERCISE_BY_SLUG } from "../src/lib/assignments/exerciseCatalog.ts";

test("Parça Dedektifi öğrenci kataloğunda yalnızca Akıl ve Zekâ Oyunları altında görünür", async () => {
  const slug = "parca-dedektifi";
  assert.ok(CATEGORY_EXERCISE_SLUGS["word-games"].includes(slug));
  assert.ok(!CATEGORY_EXERCISE_SLUGS.attention.includes(slug));
  assert.equal(Object.values(CATEGORY_EXERCISE_SLUGS).flat().filter((item) => item === slug).length, 1);

  const cards = PREVIEW_EXERCISE_GROUPS.flatMap((group) =>
    group.exercises.filter((exercise) => exercise.slug === slug),
  );
  assert.equal(cards.length, 1);
  assert.equal(cards[0].title, "Parça Dedektifi");
  assert.equal(cards[0].href, "/egzersizler/parca-dedektifi");
  assert.equal(cards[0].description, "Parçaları birleştir, görsel dikkatini ve problem çözme becerilerini geliştir.");
  assert.equal(cards[0].image, "/exercise-visuals/exercises/parca-dedektifi.svg");

  const assignment = ASSIGNMENT_EXERCISE_BY_SLUG.get(slug);
  assert.equal(assignment?.route, "/egzersizler/parca-dedektifi");
  assert.equal(assignment?.assignmentEnabled, true);

  const center = await readFile(new URL("../src/app/egzersizler/ExercisesCenterClient.tsx", import.meta.url), "utf8");
  assert.match(center, /title: "Par\\u00e7a Dedektifi"/);
  assert.match(center, /image: "\/exercise-visuals\/exercises\/parca-dedektifi\.svg"/);
});
