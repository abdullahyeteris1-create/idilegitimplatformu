import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { CATEGORY_EXERCISE_SLUGS, PREVIEW_EXERCISE_GROUPS } from "../src/components/exercises-preview/exercisePreviewGroups.ts";
import { categories } from "../src/components/student-panel-preview/data.ts";
import { ASSIGNMENT_EXERCISE_BY_SLUG } from "../src/lib/assignments/exerciseCatalog.ts";
import { ASSIGNMENT_EXERCISE_CATALOG } from "../src/lib/assignments/assignmentExerciseCatalog.ts";
import { SELECTABLE_EDUCATION_PROGRAM_EXERCISE_CATALOG } from "../src/lib/education-programs/exerciseCatalog.ts";

const retiredSlugs = ["gorsel-puzzle", "dikkat-labirenti"];

test("retired exercises are hidden from every shared student catalog view and word-games counts follow visible entries", () => {
  const visibleSlugs = PREVIEW_EXERCISE_GROUPS.flatMap((group) => group.exercises.map((exercise) => exercise.slug));
  for (const slug of retiredSlugs) {
    assert.equal(visibleSlugs.includes(slug), false, `${slug} should not appear in any of the four shared catalogs`);
    assert.equal(ASSIGNMENT_EXERCISE_BY_SLUG.get(slug)?.isStudentCatalogVisible, false);
  }

  assert.equal(visibleSlugs.includes("parca-dedektifi"), true);
  const wordGamesGroup = PREVIEW_EXERCISE_GROUPS.find((group) => group.id === "word-games");
  assert.equal(wordGamesGroup?.exercises.length, CATEGORY_EXERCISE_SLUGS["word-games"].length - retiredSlugs.length);
  const wordGames = categories.find((category) => category.id === "word-games");
  assert.equal(wordGames?.count, 3);
  assert.ok(wordGames?.examples.some((exercise) => exercise.href === "/egzersizler/parca-dedektifi"));
  assert.ok(!wordGames?.examples.some((exercise) => retiredSlugs.some((slug) => exercise.href.endsWith(`/${slug}`))));
});

test("classic catalog applies the same visibility gate as the other three shared views", async () => {
  const center = await readFile(new URL("../src/app/egzersizler/ExercisesCenterClient.tsx", import.meta.url), "utf8");
  assert.match(center, /isExerciseRouteVisibleInStudentCatalog\(exercise\.href\)/);
});

test("new teacher assignments and education-program templates cannot select retired exercises while old records still resolve", async () => {
  for (const slug of retiredSlugs) {
    const existing = ASSIGNMENT_EXERCISE_BY_SLUG.get(slug);
    assert.ok(existing, `${slug} metadata remains available for existing tasks and history`);
    assert.equal(existing.assignmentEnabled, false);
    assert.equal(ASSIGNMENT_EXERCISE_CATALOG.some((exercise) => exercise.exerciseSlug === slug), false);
    assert.equal(SELECTABLE_EDUCATION_PROGRAM_EXERCISE_CATALOG.some((exercise) => exercise.slug === slug), false);
  }

  assert.equal(ASSIGNMENT_EXERCISE_BY_SLUG.get("parca-dedektifi")?.assignmentEnabled, true);

  const [teacherAssignments, templateEditor] = await Promise.all([
    readFile(new URL("../src/app/ogretmen/idil-panel/odevler/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/education-programs/EducationProgramTemplateEditor.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(teacherAssignments, /ASSIGNMENT_EXERCISE_CATALOG\.filter\(\(item\) => item\.assignmentEnabled\)/);
  assert.match(templateEditor, /SELECTABLE_EDUCATION_PROGRAM_EXERCISE_CATALOG/);
});

test("direct game routes reject fresh launches but keep verified existing-task launches", async () => {
  const [puzzlePage, mazePage, launchHelper] = await Promise.all([
    readFile(new URL("../src/app/egzersizler/gorsel-puzzle/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/egzersizler/dikkat-labirenti/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/assignments/inactiveExerciseLaunch.ts", import.meta.url), "utf8"),
  ]);

  assert.match(puzzlePage, /hasExistingInactiveExerciseTask\("gorsel-puzzle"/);
  assert.match(mazePage, /hasExistingInactiveExerciseTask\("dikkat-labirenti"/);
  assert.match(puzzlePage, /redirect\("\/egzersizler"\)/);
  assert.match(mazePage, /redirect\("\/egzersizler"\)/);
  assert.match(launchHelper, /item\.studentId === access\.studentId/);
  assert.match(launchHelper, /item\.exerciseSlug === exerciseSlug/);
  assert.match(launchHelper, /String\(task\.student_id \?\? ""\) === access\.studentId/);
  assert.match(launchHelper, /String\(task\.exercise_slug \?\? ""\) === exerciseSlug/);
});

test("home quick actions retain their approved destinations and copy", async () => {
  const panel = await readFile(new URL("../src/components/student-panel-preview/StudentPanelPreview.tsx", import.meta.url), "utf8");
  assert.match(panel, /quickActionEducation[^\n]*href="\/egzersizler"/);
  assert.match(panel, /Egzersizlerini keşfet, becerilerini geliştir\./);
  assert.match(panel, /quickActionAssignments[^\n]*href="\/ogrenci\/egitim-programim"/);
});
