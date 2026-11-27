import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { ArenaTicketGate, authService, issueArenaTicket, verifyArenaTicket } from "../src/lib/zihin-arenasi/tickets.ts";
import { makeMatchFrame, parseMovement } from "../src/lib/zihin-arenasi/network.ts";
import { createNetworkArena, startArena, stepArena } from "../src/lib/zihin-arenasi/simulation.ts";

const secret = "arena test signing material longer than 32 chars";
const match = randomUUID();
const player = { match, subject: randomUUID(), role: "player", slot: 4 };
const spectator = { match, subject: "c".repeat(64), role: "spectator", slot: null };

test("signed tickets bind the match, role, seat, subject and expiration", () => {
  const ticket = issueArenaTicket(player, secret, 1000);
  assert.equal(verifyArenaTicket(ticket, match, secret, 1500)?.slot, 4);
  assert.equal(verifyArenaTicket(ticket, match, secret, 0)?.slot, 4);
  assert.equal(verifyArenaTicket(ticket, match, secret, -5000), undefined);
  assert.equal(verifyArenaTicket(ticket, randomUUID(), secret, 1500), undefined);
  assert.equal(verifyArenaTicket(ticket, match, secret, 46_000), undefined);
  assert.equal(verifyArenaTicket(ticket, match, "incorrect", 1500), undefined);
  assert.equal(verifyArenaTicket(issueArenaTicket({ ...spectator, slot: 5 }, secret, 1000), match, secret, 1500), undefined);
  assert.equal(verifyArenaTicket(issueArenaTicket(spectator, secret, 1000), match, secret, 1500)?.role, "spectator");
});

test("tickets are single-use and a fresh ticket authorizes the same player after reconnect", () => {
  const gate = new ArenaTicketGate();
  const ticket = issueArenaTicket(player, secret, 500);
  assert.equal(gate.consume(ticket, match, secret, 501)?.subject, player.subject);
  assert.equal(gate.consume(ticket, match, secret, 502), undefined);
  assert.equal(gate.consume(issueArenaTicket(player, secret, 503), match, secret, 504)?.slot, player.slot);
  assert.equal(authService(`Bearer ${secret}`, secret), true);
  assert.equal(authService(`Bearer ${secret}x`, secret), false);
});

test("spectators receive no personal target or memory list", () => {
  const state = createNetworkArena([0, 1], 60_000, () => 0.42, { mode: "sequence", difficulty: "easy" });
  startArena(state);
  for (let tick = 0; tick < 61; tick++) stepArena(state, {}, [], 50);
  assert.ok(makeMatchFrame(state, 0).task?.words.length);
  const view = makeMatchFrame(state, null);
  assert.equal(view.task, undefined);
  assert.ok(view.players.every((actor) => actor.target === undefined && actor.task === undefined));
  assert.equal(view.players.length, 2);
});

test("movement payloads cannot choose a seat or set game statistics", () => {
  assert.deepEqual(parseMovement({ x: 0, y: 1, seq: 2, slot: 5, score: 999 }, 1), { x: 0, y: 1, seq: 2 });
  assert.equal(parseMovement({ x: 2, y: 0, seq: 2 }, 1), undefined);
  assert.equal(parseMovement({ x: 0, y: 0, seq: 1 }, 1), undefined);
});
