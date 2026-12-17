import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { test } from "node:test";

const sql = async (name) => readFile(new URL(`../supabase/security-rollout/${name}`, import.meta.url), "utf8");

test("legacy all-at-once security SQL is archived outside automatic migrations", async () => {
  await access(new URL("../supabase/archive/migrations/20261217140000_harden_public_schema_access.sql", import.meta.url));
  await assert.rejects(access(new URL("../supabase/migrations/20261217140000_harden_public_schema_access.sql", import.meta.url)), { code: "ENOENT" });
});

test("security rollout table phases are disjoint and exclude RPC/default-ACL phases", async () => {
  const [content, school, student, rpc, defaults] = await Promise.all([
    sql("01_content_tables.sql"), sql("02_school_operations.sql"), sql("03_student_identity_and_results.sql"),
    sql("04_public_rpc_execute.sql"), sql("05_future_object_defaults.sql"),
  ]);
  const groups = [
    new Set(["text_library", "question_library", "reading_tests"]),
    new Set(["courses", "daily_assignment_items", "daily_assignments", "lessons", "measurements", "reports", "schedules"]),
    new Set(["students", "exercise_results"]),
  ];
  for (let left = 0; left < groups.length; left += 1) {
    for (let right = left + 1; right < groups.length; right += 1) {
      assert.equal([...groups[left]].some((table) => groups[right].has(table)), false);
    }
  }
  for (const [text, names] of [[content, groups[0]], [school, groups[1]], [student, groups[2]]]) {
    for (const table of names) assert.match(text, new RegExp(`public\\.${table}\\b`));
  }
  assert.match(rpc, /revoke execute on function/i);
  assert.doesNotMatch(rpc, /revoke all privileges on table/i);
  assert.match(defaults, /alter default privileges/i);
  assert.doesNotMatch(defaults, /revoke all privileges on table/i);
});
