import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "@colyseus/sdk";
import { CloseCode } from "@colyseus/shared-types";
import { issueArenaTicket } from "../../src/lib/zihin-arenasi/tickets.ts";
import { matchRoomId } from "../../src/lib/zihin-arenasi/platform.ts";

const ticketSecret = randomUUID() + randomUUID();
const serviceSecret = randomUUID() + randomUUID();
const match = {
  id: randomUUID(), roomId: randomUUID(), owner: "c".repeat(64), seconds: 60,
  settings: { mode: "memory", difficulty: "easy" },
  roster: Array.from({ length: 6 }, (_, slot) => ({ slot, name: `Öğrenci ${slot + 1}`, studentId: randomUUID() })),
};
const authorizations = [];
const outcomes = [];
const committed = new Map();
let unavailable = true;
let simulateLostAck = true;
const app = createServer(async (request, response) => {
  if (request.url !== "/api/zihin-arenasi/internal" || request.headers.authorization !== `Bearer ${serviceSecret}`) {
    response.writeHead(401).end();
    return;
  }
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = JSON.parse(Buffer.concat(chunks).toString());
  if (body.type === "authorize") {
    authorizations.push(body.claims);
    response.writeHead(200).end();
  } else if (body.type === "finalize") {
    outcomes.push(body);
    if (unavailable) { response.writeHead(503).end(); return; }
    if (!committed.has(body.match)) committed.set(body.match, body);
    if (simulateLostAck) {
      simulateLostAck = false;
      request.socket.destroy();
      return;
    }
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ status: committed.get(body.match).outcome }));
  } else response.writeHead(400).end();
});

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

async function until(condition, timeout = 8000) {
  const deadline = performance.now() + timeout;
  let value;
  while (!(value = condition()) && performance.now() < deadline) await delay(25);
  assert.ok(value, "Timed out waiting for arena state");
  return value;
}

const appPort = await listen(app);
const reserve = createServer();
const gamePort = await listen(reserve);
const closed = once(reserve, "close");
reserve.close();
await closed;
const directory = await mkdtemp(joinPath(tmpdir(), "zihin-arena-test-"));
let game;
let started = false;
function start() {
  started = false;
  game = spawn(process.execPath, ["out/arena-server/services/zihin-arenasi/index.js"], {
    env: {
      ...process.env, NODE_ENV: "production", ZIHIN_ARENA_PORT: String(gamePort), ARENA_LISTEN_HOST: "127.0.0.1",
      ARENA_SERVICE_SECRET: serviceSecret, ARENA_TICKET_SECRET: ticketSecret, ARENA_APP_URL: "http://127.0.0.1:" + appPort,
      ARENA_RESULTS_DIR: directory, ARENA_ENABLE_ANONYMOUS: "1",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  game.stdout.on("data", (data) => { if (String(data).includes("ws://127.0.0.1")) started = true; });
}
async function kill() {
  if (!game || game.exitCode !== null || game.signalCode !== null) return;
  const exit = once(game, "exit");
  game.kill("SIGKILL");
  await exit;
}
start();
const endpoint = `http://127.0.0.1:${gamePort}`;
const control = (body, secret = serviceSecret) => fetch(`${endpoint}/arena-control`, {
  method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify(body),
});

const spectator = { match: match.id, role: "spectator", slot: null, subject: match.owner };
const players = match.roster.map((entry) => ({ match: match.id, role: "player", slot: entry.slot, subject: entry.studentId }));
const token = (claims, time) => issueArenaTicket(claims, ticketSecret, time);
function sdk(value) {
  const client = new Client(endpoint, { headers: { Authorization: `Bearer ${value}` } });
  client.auth.token = "";
  return client;
}
function join(value) {
  return sdk(value).joinById(matchRoomId(match.id), { match: match.id });
}
const sessions = [];
async function observe(value) {
  const room = await join(value);
  const view = { room };
  sessions.push(view);
  room.onMessage("match", (frame) => { view.frame = frame; });
  room.reconnection.enabled = false;
  room.send("sync");
  return view;
}

try {
  await until(() => started, 15_000);
  assert.equal((await fetch(endpoint + "/health")).status, 200);
  assert.equal((await fetch(endpoint + "/ready")).status, 200);
  assert.equal((await fetch(endpoint + "/arena-metrics")).status, 401);
  const origin = "http://127.0.0.1:" + appPort;
  const preflight = (value) => fetch(endpoint + "/matchmake/joinById", { method: "OPTIONS", headers: { Origin: value } });
  assert.equal((await preflight(origin)).headers.get("access-control-allow-origin"), origin);
  assert.ok(!(await preflight("https://other.invalid")).headers.get("access-control-allow-origin"));
  assert.equal((await control({ type: "open", match }, "invalid")).status, 401);
  assert.equal((await control({ type: "open", match })).status, 204);
  assert.equal((await control({ type: "open", match })).status, 204);
  await assert.rejects(new Client(endpoint).create("zihin-arena", { name: "Anon", capacity: 2, seconds: 60 }));
  await assert.rejects(join("invalid"));
  await assert.rejects(join(token(players[0], Date.now() - 60_000)));
  await assert.rejects(join(token({ ...spectator, subject: "d".repeat(64) })));
  await assert.rejects(join(token({ ...players[0], subject: randomUUID() })));

  const viewerToken = token(spectator);
  const viewer = await observe(viewerToken);
  await assert.rejects(join(viewerToken));
  const first = await observe(token(players[0]));
  await assert.rejects(join(token(players[0])));
  const group = [first];
  for (const claims of players.slice(1)) group.push(await observe(token(claims)));
  await until(() => viewer.frame?.phase === "playing");
  assert.equal(viewer.frame.players.filter((player) => player.online).length, 6);
  await assert.rejects(join(token({ ...players[0], subject: randomUUID() })));
  assert.ok(first.frame.task.words.length === 3);
  assert.equal(viewer.frame.task, undefined);
  assert.ok(viewer.frame.players.every((player) => player.task === undefined && player.target === undefined));

  // A read-only socket sends a valid packet while gameplay is active, after the reveal.
  await until(() => first.frame.task.words === undefined, 12_000);
  const before = viewer.frame.players[0].position;
  for (let seq = 1; seq <= 5; seq++) {
    viewer.room.send("move", { x: 1, y: 0, seq, slot: 0 });
    await delay(90);
  }
  assert.deepEqual(viewer.frame.players[0].position, before);
  first.room.send("move", { slot: 5, score: 99999, seq: 1, x: 0, y: 0 });
  await delay(150);
  assert.equal(viewer.frame.players[0].score, 0);

  const oldToken = first.room.reconnectionToken;
  first.room.connection.close(CloseCode.MAY_TRY_RECONNECT);
  await until(() => viewer.frame.players[0].online === false);
  await assert.rejects(sdk("").reconnect(oldToken));
  const resumed = await observe(token(players[0]));
  await until(() => resumed.frame?.task && viewer.frame.players[0].online);
  assert.deepEqual(resumed.frame.players[0].position, before);
  assert.equal(resumed.frame.task.id, first.frame.task.id);
  assert.equal(resumed.frame.task.done, first.frame.task.done);
  assert.equal(authorizations.filter((entry) => entry.subject === players[0].subject).length, 2);

  const flooded = group[4];
  for (let i = 0; i < 100; i++) flooded.room.send("move", { seq: i + 1, x: 999, y: 999 });
  await until(() => !flooded.room.connection.isOpen);
  assert.equal(resumed.room.connection.isOpen, true);
  const kicked = group.at(-1);
  assert.equal((await control({ type: "kick", matchId: match.id, slot: 5 })).status, 204);
  await until(() => viewer.frame.players[5].online === false);
  await assert.rejects(join(token(players[5])));
  await until(() => !kicked.room.connection.isOpen);
  await until(() => outcomes.length > 0, 60_000);
  assert.equal(outcomes[0].outcome, "completed");
  assert.equal(outcomes[0].match, match.id);
  assert.equal(outcomes[0].scores.length, 6);
  assert.equal(outcomes[0].scores[0].score, 0);
  assert.equal(viewer.frame.phase, "finished");
  const unfinished = { ...match, id: randomUUID(), roomId: randomUUID() };
  assert.equal((await control({ type: "open", match: unfinished })).status, 204);
  const durable = async (id) => JSON.parse(await readFile(joinPath(directory, id + ".json"), "utf8"));
  assert.equal((await durable(match.id)).outcome, "completed");
  assert.equal((await durable(unfinished.id)).outcome, "active");
  await until(() => outcomes.filter((result) => result.match === match.id).length >= 2);
  await kill();
  unavailable = false;
  start();
  await until(() => started);
  await until(() => committed.size === 2);
  await until(() => outcomes.filter((result) => result.match === match.id).length >= 4);
  assert.deepEqual(committed.get(match.id).scores, outcomes[0].scores);
  assert.equal(committed.get(unfinished.id).outcome, "cancelled");
  assert.deepEqual(committed.get(unfinished.id).scores, []);
  const metrics = async () => (await fetch(endpoint + "/arena-metrics", { headers: { authorization: "Bearer " + serviceSecret } })).json();
  const deadline = Date.now() + 6000;
  while ((await metrics()).pendingResults && Date.now() < deadline) await delay(100);
  assert.equal((await metrics()).pendingResults, 0);
  console.log("Production Arena passed six plus spectator, origin and ticket security, fresh reconnect, kick, input flood, DB failures, restart, lost acknowledgement and incomplete match cancellation.");
} finally {
  await Promise.allSettled(sessions.filter(({ room }) => room.connection.isOpen).map(({ room }) => room.leave()));
  await kill();
  app.closeAllConnections();
  app.close();
  for (const file of await readdir(directory)) await unlink(joinPath(directory, file));
  await rmdir(directory);
}
