import assert from "node:assert/strict";
import { test } from "node:test";
import { canAccessArenaStudent, canAccessArenaTeacher, isArenaEnabled } from "../src/lib/zihin-arenasi/access.ts";

const student = "12345678-ab12-4321-8000-000000000001";
const outsider = "12345678-ab12-4321-8000-000000000002";
const keys = ["ARENA_ENABLED", "ARENA_ACCESS", "ARENA_PILOT_TEACHER_USERNAME", "ARENA_PILOT_STUDENT_IDS", "ADMIN_USERNAME"];

function fixture(context, overrides = {}) {
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  Object.assign(process.env, overrides);
  context.after(() => {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });
}

test("Arena remains off without an explicit flag, including with broad access configured", (context) => {
  fixture(context, { ARENA_ACCESS: "all" });
  assert.equal(isArenaEnabled(), false);
  assert.equal(canAccessArenaTeacher(), false);
  assert.equal(canAccessArenaStudent(student), false);
  process.env.ARENA_ENABLED = "false";
  assert.equal(canAccessArenaTeacher(), false);
});

test("Arena pilot admits only the configured teacher and listed student UUIDs", (context) => {
  fixture(context, {
    ARENA_ENABLED: "true",
    ADMIN_USERNAME: "Teacher",
    ARENA_PILOT_TEACHER_USERNAME: " Teacher ",
    ARENA_PILOT_STUDENT_IDS: " " + student.toUpperCase() + " ",
  });
  assert.equal(canAccessArenaTeacher(), true);
  assert.equal(canAccessArenaStudent(student), true);
  assert.equal(canAccessArenaStudent(outsider), false);
  process.env.ARENA_PILOT_TEACHER_USERNAME = "Unrelated";
  process.env.ARENA_PILOT_STUDENT_IDS += ",invalid";
  assert.equal(canAccessArenaTeacher(), false);
  assert.equal(canAccessArenaStudent(student), false);
});

test("Unknown and incomplete pilot settings fail closed; all mode is explicit", (context) => {
  fixture(context, { ARENA_ENABLED: "true" });
  assert.equal(canAccessArenaStudent(student), false);
  assert.equal(canAccessArenaTeacher(), false);
  process.env.ARENA_ACCESS = "typo";
  assert.equal(canAccessArenaStudent(student), false);
  process.env.ARENA_ACCESS = "all";
  assert.equal(canAccessArenaStudent(student), true);
  assert.equal(canAccessArenaStudent("invalid"), false);
  assert.equal(canAccessArenaTeacher(), true);
});
