import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const galleryPath = join(root, "public/exercise-visuals/parca-dedektifi/gallery.json");
const gamePath = join(root, "public/exercise-visuals/parca-dedektifi/game.html");
const gallery = JSON.parse(await readFile(galleryPath, "utf8"));
const game = await readFile(gamePath, "utf8");
const scripts = [...game.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
const commonJsModule = { exports: {} };
vm.runInNewContext(scripts[0], { module: commonJsModule });
const engine = commonJsModule.exports;

test("gallery has 61 separate WebP images in the ten supported categories", async () => {
  assert.equal(gallery.length, 61);
  assert.equal(new Set(gallery.map((image) => image.id)).size, 61);
  assert.equal(new Set(gallery.map((image) => image.category)).size, 10);
  assert.deepEqual([...new Set(gallery.map((image) => image.style))].sort(), ["illustration", "photo"]);
  for (const image of gallery) {
    assert.match(image.src, /^\/exercise-visuals\/parca-dedektifi\/images\/.+\.webp$/);
    const bytes = await readFile(join(root, "public", image.src.slice(1)));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  }
  assert.doesNotMatch(`${JSON.stringify(gallery)} ${game}`, /Dinozorlar|Klasik yapboz|classic-jigsaw/i);
  assert.doesNotMatch(game, /data:image\/webp;base64/);
});

test("the original three puzzle modes start with a non-complete, applicable state", () => {
  for (const mode of ["swap", "rotate", "slide"]) {
    const state = engine.create({ rows: 4, cols: 4, mode, seed: 314159 });
    assert.equal(state.mode, mode);
    assert.equal(engine.solved(state), false);
    assert.ok(engine.progress(state) < 16);
  }
});

test("swap, rotate and slide actions can complete a played round", () => {
  const swap = engine.create({ rows: 2, cols: 2, mode: "swap", seed: 71 });
  for (let index = 0; index < swap.order.length; index += 1) {
    if (swap.order[index] === index) continue;
    const other = swap.order.indexOf(index, index + 1);
    assert.equal(engine.apply(swap, { type: "swap", from: index, to: other }), true);
  }
  assert.equal(engine.solved(swap), true);

  const rotate = engine.create({ rows: 2, cols: 2, mode: "rotate", seed: 73 });
  for (let index = 0; index < rotate.rotation.length; index += 1) {
    while (rotate.rotation[index] !== 0) assert.equal(engine.apply(rotate, { type: "rotate", index }), true);
  }
  assert.equal(engine.solved(rotate), true);

  const slide = engine.create({ rows: 2, cols: 2, mode: "slide", seed: 79 });
  const start = slide.order.join(",");
  const queue = [slide.order.slice()];
  const previous = new Map([[start, null]]);
  for (let cursor = 0; cursor < queue.length && !previous.has("0,1,2,3"); cursor += 1) {
    const order = queue[cursor];
    const blank = order.indexOf(3);
    for (const index of engine.neighbors(blank, 2, 2)) {
      const next = order.slice();
      [next[blank], next[index]] = [next[index], next[blank]];
      const key = next.join(",");
      if (previous.has(key)) continue;
      previous.set(key, { parent: order.join(","), index });
      queue.push(next);
    }
  }
  let key = "0,1,2,3";
  const actions = [];
  while (key !== start) {
    const step = previous.get(key);
    actions.push({ type: "slide", index: step.index });
    key = step.parent;
  }
  for (const action of actions.reverse()) assert.equal(engine.apply(slide, action), true);
  assert.equal(engine.solved(slide), true);
});

test("slide boards at 4, 9, 100, 225 and 400 pieces remain solvable", () => {
  for (const size of [2, 3, 10, 15, 20]) {
    for (let seed = 1; seed <= 24; seed += 1) {
      const state = engine.create({ rows: size, cols: size, mode: "slide", seed });
      const values = state.order.filter((value) => value !== size * size - 1);
      const inversions = values.reduce((sum, value, index) => sum + values.slice(index + 1).filter((other) => value > other).length, 0);
      const blankRowFromBottom = size - Math.floor(state.order.indexOf(size * size - 1) / size);
      const isSolvable = size % 2 === 1
        ? inversions % 2 === 0
        : (inversions + blankRowFromBottom) % 2 === 1;
      assert.equal(isSolvable, true, `size=${size}, seed=${seed}`);
    }
  }
});

test("student progress, no-repeat history, lazy gallery and hold release are retained", () => {
  assert.match(game, /idil-current-student/);
  assert.match(game, /history\.map\(h=>h\.imageId\)/);
  assert.match(game, /loading='lazy'/);
  assert.match(game, /pointerup/);
  assert.match(game, /pointercancel/);
  assert.match(game, /visibilitychange/);
  assert.match(game, /parca-dedektifi:completed/);
  assert.match(game, /parca-dedektifi:dispose/);
});

test("result logging is server-authenticated and records puzzle metrics", async () => {
  const route = await readFile(join(root, "src/app/api/student/results/route.ts"), "utf8");
  const types = await readFile(join(root, "src/lib/results/types.ts"), "utf8");
  for (const field of ["puzzleType", "imageId", "imageTitle", "category", "pieceCount", "moveCount", "hintCount", "referenceViewCount", "completedPercent"]) {
    assert.match(route, new RegExp(`${field}:`));
  }
  assert.match(route, /verifyStudentAccess/);
  assert.doesNotMatch(route, /studentId\s*:\s*body/);
  assert.match(types, /"parca-dedektifi"/);
});

test("teachers can assign the supported puzzle mode, category and piece levels", async () => {
  const catalog = await readFile(join(root, "src/lib/assignments/assignmentExerciseCatalog.ts"), "utf8");
  const whitelist = await readFile(join(root, "supabase/migrations/20261217173203_parca_dedektifi_template_whitelist.sql"), "utf8");
  assert.match(catalog, /exerciseSlug: "parca-dedektifi"/);
  assert.match(catalog, /\["swap", "rotate", "slide"\]/);
  assert.match(catalog, /225, 400/);
  assert.match(whitelist, /'parca-dedektifi'/);
  assert.match(whitelist, /create or replace function public\.assign_education_program_template_v1/i);
  assert.match(whitelist, /security definer/i);
  assert.match(whitelist, /set search_path to 'public', 'pg_temp'/i);
  const rollback = await readFile(join(root, "supabase/rollbacks/20261217173203_rollback_parca_dedektifi_template_whitelist.sql"), "utf8");
  assert.doesNotMatch(rollback, /'parca-dedektifi'/);
  assert.doesNotMatch(rollback, /'saray-dedektifi'|'anlik-goruntu'/);
});

test("only the targeted Parça Dedektifi migration remains in the automatic migration path", async () => {
  const targeted = join(root, "supabase/migrations/20261217173203_parca_dedektifi_template_whitelist.sql");
  const broad = join(root, "supabase/migrations/20261217120000_add_parca_dedektifi_to_exercise_whitelist.sql");
  const archived = join(root, "supabase/archive/migrations/20261217120000_add_parca_dedektifi_to_exercise_whitelist.sql");
  const targetedRollback = join(root, "supabase/rollbacks/20261217173203_rollback_parca_dedektifi_template_whitelist.sql");
  const archivedRollback = join(root, "supabase/archive/rollbacks/20261217120000_rollback_parca_dedektifi_whitelist.sql");
  await access(targeted);
  await access(targetedRollback);
  await access(archived);
  await access(archivedRollback);
  await assert.rejects(access(broad), { code: "ENOENT" });
});
