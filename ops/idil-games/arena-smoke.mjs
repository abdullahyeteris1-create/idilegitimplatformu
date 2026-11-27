import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "@colyseus/sdk";
import platform from "./out/arena-server/src/lib/zihin-arenasi/platform.js";
import tickets from "./out/arena-server/src/lib/zihin-arenasi/tickets.js";

const app = "http://127.0.0.1:3218";
const arena = "http://127.0.0.1:3217";
const headers = {
  authorization: "Bearer " + process.env.ARENA_SERVICE_SECRET,
  "content-type": "application/json",
};

function runFixture() {
  let available = false;
  const attempts = [];
  const saved = new Map();
  const server = createServer(async (request, response) => {
    if (request.headers.authorization !== headers.authorization) { response.writeHead(401).end(); return; }
    if (request.method === "POST" && request.url === "/available") {
      available = true;
      response.writeHead(204).end();
      return;
    }
    if (request.method === "GET" && request.url === "/state") {
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ attempts, saved: [...saved.values()] }));
      return;
    }
    if (request.url !== "/api/zihin-arenasi/internal" || request.method !== "POST") { response.writeHead(404).end(); return; }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (body.type === "authorize") { response.writeHead(200).end(); return; }
    if (body.type !== "finalize") { response.writeHead(400).end(); return; }
    attempts.push(body);
    if (!available) { response.writeHead(503).end(); return; }
    if (!saved.has(body.match)) saved.set(body.match, body);
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ status: saved.get(body.match).outcome }));
  });
  server.listen(3218, "127.0.0.1");
}

async function request(base, path, body) {
  return fetch(base + path, { headers, signal: AbortSignal.timeout(2000),
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}) });
}

async function until(check, timeout = 8000) {
  const deadline = performance.now() + timeout;
  do {
    const value = await check();
    if (value) return value;
    await delay(80);
  } while (performance.now() < deadline);
  throw new Error("Arena smoke timed out");
}

const getState = async () => (await request(app, "/state")).json();
const getMatches = () => ["word", "memory"].map((mode) => ({
  id: randomUUID(), roomId: randomUUID(), owner: "a".repeat(64), seconds: 60,
  settings: { mode, difficulty: "easy" },
  roster: Array.from({ length: 6 }, (_, slot) => ({ slot, name: "Test " + slot, studentId: randomUUID() })),
}));

async function verify() {
  await until(async () => {
    try { return (await request(arena, "/ready")).ok && (await request(app, "/state")).ok; }
    catch { return false; }
  });
  assert.equal((await request(arena, "/health")).status, 200);
  assert.equal((await fetch(arena + "/arena-metrics")).status, 401);
  switch (process.argv[2]) {
    case "first": {
      const [played, unfinished] = getMatches();
      assert.equal((await request(arena, "/arena-control", { type: "open", match: played })).status, 204);
      await assert.rejects(new Client(arena).create("zihin-arena", { name: "Anon", capacity: 2, seconds: 60 }));
      const peers = [];
      try {
        const claims = played.roster.map(({ slot, studentId }) => ({ role: "player", slot, subject: studentId }));
        claims.push({ role: "spectator", slot: null, subject: played.owner });
        for (const claim of claims) {
          const token = tickets.issueArenaTicket({ ...claim, match: played.id }, process.env.ARENA_TICKET_SECRET);
          const client = new Client(arena, { headers: { Authorization: "Bearer " + token } });
          client.auth.token = "";
          const room = await client.joinById(platform.matchRoomId(played.id), { match: played.id });
          room.reconnection.enabled = false;
          const peer = { room };
          peers.push(peer);
          room.onMessage("match", (frame) => { peer.frame = frame; });
          room.send("sync");
        }
        await until(() => peers.at(-1).frame?.phase === "playing");
        assert.equal(peers.at(-1).frame.players.filter((player) => player.online).length, 6);
        await until(() => peers.at(-1).frame?.phase === "finished", 75_000);
        const state = await until(async () => {
          const current = await getState();
          return current.attempts.filter(({ match }) => match === played.id).length >= 2 ? current : null;
        });
        assert.equal(state.saved.length, 0);
        assert.equal((await request(arena, "/arena-control", { type: "open", match: unfinished })).status, 204);
        assert.ok(state.attempts.some(({ match, outcome, scores }) => match === played.id && outcome === "completed" && scores.length === 6));
        console.log("Six players plus spectator finished. The callback outage kept the result pending on disk.");
      } finally {
        await Promise.allSettled(peers.filter(({ room }) => room.connection.isOpen).map(({ room }) => room.leave()));
      }
      break;
    }
    case "second": {
      const previous = await getState();
      assert.equal((await request(app, "/available", {})).status, 204);
      const recovered = await until(async () => {
        const current = await getState();
        return current.saved.length === 2 ? current : null;
      });
      const completed = recovered.saved.find(({ outcome }) => outcome === "completed");
      assert.deepEqual(completed, previous.attempts.find(({ outcome }) => outcome === "completed"));
      assert.equal(completed.scores.length, 6);
      assert.deepEqual(recovered.saved.find(({ outcome }) => outcome === "cancelled").scores, []);
      console.log("Recreated container recovered the completed result and cancelled the interrupted match.");
      break;
    }
    default: throw new Error("Unknown test stage");
  }
}

if (process.argv[2] === "fixture") runFixture();
else await verify();
