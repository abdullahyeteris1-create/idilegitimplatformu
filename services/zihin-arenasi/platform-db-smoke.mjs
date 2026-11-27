import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";

const modulePath = process.env.ARENA_PGLITE_MODULE ?? "out/arena-sql/node_modules/@electric-sql/pglite/dist/index.js";
const { PGlite } = await import(pathToFileURL(resolve(modulePath)).href);
const migration = new URL("../../supabase/migrations/20261126173247_create_zihin_arena_platform.sql", import.meta.url);
const db = new PGlite();
const owner = "c".repeat(64);
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create table public.students (id uuid primary key);
    grant select on public.students to service_role;
  `);
  await db.exec(await readFile(migration, "utf8"));
  const students = Array.from({ length: 7 }, () => randomUUID());
  for (const id of students) await db.query("insert into students(id) values ($1)", [id]);

  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select * from arena_rooms"), /permission denied/i);
    await assert.rejects(db.query("select arena_join_v1('123456', $1, 'Test')", [students[0]]), /permission denied/i);
    await assert.rejects(db.query("select arena_finalize_v1($1, 'cancelled', '[]')", [randomUUID()]), /permission denied/i);
    await db.exec("reset role");
  }

  await db.exec("set role service_role");
  const result = await db.query("insert into arena_rooms (code, owner_hash, mode, difficulty, capacity, seconds) values ('123456', $1, 'word', 'medium', 6, 60) returning id", [owner]);
  const room = result.rows[0].id;
  for (const [index, id] of students.slice(0, 6).entries()) {
    await db.query("select arena_join_v1('123456', $1, $2)", [id, `Öğrenci ${index + 1}`]);
  }
  await assert.rejects(db.query("select arena_join_v1('123456', $1, 'Fazla')", [students[6]]), /arena_full/);
  await db.query("select arena_join_v1('123456', $1, 'Aynı hesap')", [students[0]]);
  assert.equal((await db.query("select count(*)::int as count from arena_room_members")).rows[0].count, 6);
  await assert.rejects(db.query("select arena_start_v1($1, $2)", [room, "d".repeat(64)]), /arena_forbidden/);
  await assert.rejects(db.query("select arena_start_v1($1, $2)", [room, owner]), /arena_not_ready/);
  for (const id of students.slice(0, 6)) await db.query("select arena_ready_v1($1,$2,true)", [room, id]);
  const begin = () => db.query("select arena_start_v1($1, $2) as id", [room, owner]);
  const match = (await begin()).rows[0].id;
  assert.equal((await begin()).rows[0].id, match);
  const scores = Array.from({ length: 6 }, (_, slot) => ({ slot, score: slot < 3 ? 100 : 0, correct: slot < 3 ? 1 : 0, wrong: slot === 2 ? 1 : 0, completedTasks: slot < 3 ? 1 : 0, longestTask: 0 }));
  const finish = (id, outcome, rows) => db.query("select arena_finalize_v1($1, $2, $3) as status", [id, outcome, JSON.stringify(rows)]);
  await assert.rejects(finish(match, "completed", scores.slice(0, 5)), /arena_invalid_result/);
  const invalid = scores.map((score, index) => index === 0 ? { ...score, score: 999 } : score);
  await assert.rejects(finish(match, "completed", invalid), /arena_invalid_result/);
  assert.equal((await finish(match, "completed", scores)).rows[0].status, "completed");
  assert.equal((await finish(match, "completed", scores)).rows[0].status, "completed");
  const stored = (await db.query("select student_id,rank,accuracy from arena_match_results where match_id=$1 order by slot", [match])).rows;
  assert.equal(stored.length, 6);
  assert.deepEqual(stored.slice(0, 3).map(({ rank, accuracy }) => [rank, accuracy]), [[1, 100], [1, 100], [3, 50]]);

  for (const id of students.slice(0, 6)) await db.query("select arena_ready_v1($1,$2,true)", [room, id]);
  const rematch = (await begin()).rows[0].id;
  assert.notEqual(rematch, match);
  await db.query("select arena_manage_v1($1,$2,'kick',$3)", [room, owner, students[5]]);
  await assert.rejects(db.query("select arena_join_v1('123456',$1,'Çıkarılan')", [students[5]]), /arena_forbidden/);
  await db.query("select arena_manage_v1($1,$2,'close',null)", [room, owner]);
  assert.equal((await finish(rematch, "completed", scores)).rows[0].status, "cancelled");
  assert.equal((await db.query("select count(*)::int as count from arena_match_results where match_id=$1", [rematch])).rows[0].count, 0);
  console.log("Isolated PostgreSQL passed RLS/grants, six seats, ownership, idempotent results, ranking and cancellation.");
} finally { await db.close(); }
