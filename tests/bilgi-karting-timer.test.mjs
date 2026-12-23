import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { getSnapshotSecondsLeft } from "../src/lib/bilgi-karting/timer.ts";

const client = await readFile("src/components/bilgi-karting/BilgiKartingMultiplayerClient.tsx", "utf8");
const server = await readFile("src/lib/bilgi-karting/server.ts", "utf8");
const sql = await readFile("supabase/migrations/20261222150000_add_bilgi_karting_game_rooms.sql", "utf8");
const route = await readFile("src/app/api/game-rooms/[roomId]/bilgi-karting/route.ts", "utf8");

test("Bilgi Karting countdown follows the server snapshot and local monotonic elapsed time", () => {
  assert.equal(getSnapshotSecondsLeft(15, 0), 15);
  assert.equal(getSnapshotSecondsLeft(15, 999), 15);
  assert.equal(getSnapshotSecondsLeft(15, 1_000), 14);
  assert.equal(getSnapshotSecondsLeft(15, 14_999), 1);
  assert.equal(getSnapshotSecondsLeft(15, 15_000), 0);
  assert.equal(getSnapshotSecondsLeft(9, -1), 9);
  assert.equal(getSnapshotSecondsLeft(15, 30_000), 0);
  assert.equal(getSnapshotSecondsLeft(Number.NaN, 0), 0);
});

test("Bilgi Karting timer uses snapshot seconds, retries a premature tick, and does not trust the browser wall clock", () => {
  assert.match(client, /getSnapshotSecondsLeft\(game\.secondsLeft/);
  assert.match(client, /performance\.now\(\)/);
  assert.doesNotMatch(client, /now - game\.questionStartedAt/);
  assert.match(client, /attemptAt - lastTickAttempt\.current\.at < 1000/);
  assert.match(client, /requestId !== snapshotRequest\.current/);
  assert.match(client, /secondsLeft <= 0/);
  assert.match(client, /cache: "no-store"/);
  assert.match(route, /Cache-Control.*private, no-store/);
  assert.match(client, /Bitiş çizgisi/);
});

test("Bilgi Karting start and each next question establish a fresh database timestamp", () => {
  assert.match(sql, /insert into public\.bilgi_karting_games \(room_id, phase, questions, question_index, question_started_at\)[\s\S]*?values \(p_room_id, 'race', p_questions, 0, now\(\)\)/);
  assert.match(sql, /set question_index = question_index \+ 1, question_started_at = now\(\), updated_at = now\(\)/);
  assert.match(sql, /clock_timestamp\(\) < v_game\.question_started_at \+ interval '15 seconds' then return jsonb_build_object\('changed', false/);
  assert.match(sql, /v_game\.question_index >= jsonb_array_length\(v_game\.questions\) - 1/);
  assert.match(server, /new Date\(String\(game\.question_started_at\)\)\.getTime\(\)/);
  assert.match(server, /Math\.min\(SECONDS_PER_QUESTION, SECONDS_PER_QUESTION - Math\.floor\(\(Date\.now\(\) - questionStartedAt\) \/ 1000\)\)/);
});
