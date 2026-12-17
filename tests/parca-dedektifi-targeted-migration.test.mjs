import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const migration = readFileSync(
  new URL("../supabase/migrations/20261217173203_parca_dedektifi_template_whitelist.sql", import.meta.url),
  "utf8",
);
const rollback = readFileSync(
  new URL("../supabase/rollbacks/20261217173203_rollback_parca_dedektifi_template_whitelist.sql", import.meta.url),
  "utf8",
);

function normalizeSql(sql) {
  return sql
    .replace(/^\s*--.*$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

test("targeted migration changes only the Parça Dedektifi whitelist item", () => {
  assert.match(migration, /security definer/i);
  assert.match(rollback, /security definer/i);
  assert.match(migration, /set search_path to 'public', 'pg_temp'/i);
  assert.match(rollback, /set search_path to 'public', 'pg_temp'/i);
  assert.match(migration, /'parca-dedektifi'/);
  assert.doesNotMatch(rollback, /'parca-dedektifi'/);
  for (const forbidden of ["'saray-dedektifi'", "'anlik-goruntu'"]) {
    assert.doesNotMatch(migration, new RegExp(forbidden.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.doesNotMatch(rollback, new RegExp(forbidden.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }

  const forwardWithoutParca = normalizeSql(migration).replace(", 'parca-dedektifi'", "");
  assert.equal(forwardWithoutParca, normalizeSql(rollback));
});

test("migration preserves the observed production function comment and grants", () => {
  const productionComment = "Atomically assigns a published education-program template. Supports custom 1-60 day templates with a catalog-synchronized exercise whitelist.";
  assert.ok(migration.includes(productionComment));
  assert.ok(rollback.includes(productionComment));
  assert.doesNotMatch(migration, /grant\s+execute|revoke\s+/i);
  assert.doesNotMatch(rollback, /grant\s+execute|revoke\s+/i);
});
