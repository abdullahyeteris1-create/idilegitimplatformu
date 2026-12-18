import assert from "node:assert/strict";
import test from "node:test";
import { fetchAllSupabasePages, SUPABASE_DEFAULT_MAX_ROWS } from "../src/lib/supabase/fetchAllPages.ts";

test("all question rows beyond Supabase's 1000-row cap are collected without gaps", async () => {
  const rows = Array.from({ length: 1_109 }, (_, id) => ({ id, active: id < 1_086 }));
  const ranges = [];
  const result = await fetchAllSupabasePages(async (from, to) => {
    ranges.push([from, to]);
    return { data: rows.filter((row) => row.active).slice(from, to + 1), error: null };
  });

  assert.equal(SUPABASE_DEFAULT_MAX_ROWS, 1_000);
  assert.deepEqual(ranges, [[0, 999], [1_000, 1_999]]);
  assert.equal(result.error, null);
  assert.equal(result.data.length, 1_086);
  assert.deepEqual(result.data.map((row) => row.id), rows.filter((row) => row.active).map((row) => row.id));
});

test("pagination continues after exact-size pages and returns every row once", async () => {
  const rows = Array.from({ length: 2_347 }, (_, id) => id);
  const ranges = [];
  const result = await fetchAllSupabasePages(async (from, to) => {
    ranges.push([from, to]);
    return { data: rows.slice(from, to + 1), error: null };
  });

  assert.deepEqual(ranges, [[0, 999], [1_000, 1_999], [2_000, 2_999]]);
  assert.equal(result.data.length, rows.length);
  assert.deepEqual(result.data, rows);
});

test("a page error stops pagination and never returns partial content as complete", async () => {
  let calls = 0;
  const result = await fetchAllSupabasePages(async () => {
    calls += 1;
    return calls === 1
      ? { data: Array.from({ length: 1_000 }, (_, id) => id), error: null }
      : { data: null, error: new Error("page failed") };
  });

  assert.equal(calls, 2);
  assert.equal(result.data, null);
  assert.match(result.error.message, /page failed/);
});
