import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const gate = JSON.parse(readFileSync(new URL("../supabase/production-migration-gate.json", import.meta.url), "utf8"));
const guardUrl = new URL("../scripts/supabase/db-push-guard.mjs", import.meta.url);

test("production migration gate fails closed until history reconciliation is approved", () => {
  assert.equal(gate.status, "blocked");
  assert.equal(packageJson.scripts["supabase:db-push"], "node scripts/supabase/db-push-guard.mjs");
  const result = spawnSync(process.execPath, [fileURLToPath(guardUrl)], { encoding: "utf8" });
  assert.equal(result.status, 3);
  assert.match(result.stderr, /db push blocked/i);
  assert.doesNotMatch(result.stderr, /password|secret|key=/i);
});

test("package exposes a read-only gate check and no unguarded db push script", () => {
  assert.equal(packageJson.scripts["supabase:migration-gate:check"], "node scripts/supabase/db-push-guard.mjs --check");
  for (const [name, command] of Object.entries(packageJson.scripts)) {
    if (name === "supabase:db-push") continue;
    assert.doesNotMatch(command, /supabase\s+db\s+push/i, `${name} must not bypass the migration gate`);
  }
});
