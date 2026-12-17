import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const route = await readFile("src/app/api/content-library/route.ts", "utf8");
const migration = await readFile("supabase/migrations/20261217150000_create_question_library.sql", "utf8");

test("question_library migration matches the inspected production table schema", () => {
  assert.match(migration, /id uuid primary key default gen_random_uuid\(\)/);
  assert.match(migration, /text_id uuid references public\.text_library\(id\) on delete cascade/);
  assert.match(migration, /question text not null/);
  assert.match(migration, /options jsonb not null default '\[\]'::jsonb/);
  assert.match(migration, /correct_answer text not null/);
  assert.match(migration, /explanation text/);
  assert.match(migration, /is_active boolean not null default true/);
  assert.match(migration, /alter table public\.question_library enable row level security/);
});

test("content API rejects fields that do not exist in the production question schema", () => {
  assert.doesNotMatch(route, /question_order|question_type/);
});
