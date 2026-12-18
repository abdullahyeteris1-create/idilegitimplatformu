import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const migration = readFileSync("supabase/migrations/20261218140000_revoke_anon_exercise_results_access.sql", "utf8");
const rollback = readFileSync("supabase/rollbacks/20261218140000_restore_anon_exercise_results_access.sql", "utf8");

test("targeted exercise_results migration revokes only anonymous table privileges and retains server access", () => {
  assert.match(migration, /REVOKE\s+ALL\s+PRIVILEGES\s+ON\s+TABLE\s+public\.exercise_results\s+FROM\s+anon/i);
  assert.doesNotMatch(migration, /\b(?:students|text_library|question_library|reading_tests|paragraph_questions|daily_assignments)\b/i);
  assert.match(migration, /has_table_privilege\('anon',\s*'public\.exercise_results',\s*'SELECT'\)/i);
  assert.match(migration, /has_table_privilege\('service_role',\s*'public\.exercise_results',\s*'SELECT'\)/i);
  assert.doesNotMatch(migration, /\b(?:GRANT|ALTER\s+DEFAULT\s+PRIVILEGES)\b/i);
});

test("targeted rollback restores only the prior anonymous exercise_results grants", () => {
  assert.match(rollback, /GRANT\s+ALL\s+PRIVILEGES\s+ON\s+TABLE\s+public\.exercise_results\s+TO\s+anon/i);
  assert.doesNotMatch(rollback, /\b(?:students|text_library|question_library|reading_tests|paragraph_questions|daily_assignments)\b/i);
});
