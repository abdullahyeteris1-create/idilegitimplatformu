import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readdir, rmdir, unlink } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "@colyseus/sdk";
import platform from "../../out/arena-server/src/lib/zihin-arenasi/platform.js";
import tickets from "../../out/arena-server/src/lib/zihin-arenasi/tickets.js";

const duration = 15_000;
const service = randomUUID() + randomUUID();
const ticket = randomUUID() + randomUUID();
const headers = { authorization: "Bearer " + service, "content-type": "application/json" };
const modes = ["word", "memory", "sequence", "attention"];
const outcomes = new Map();
const app = createServer(async (req, res) => {
  if (req.headers.authorization !== headers.authorization) { res.writeHead(401).end(); return; }
  const buffers = [];
  for await (const chunk of req) buffers.push(chunk);
  const body = JSON.parse(Buffer.concat(buffers).toString());
  if (body.type === "finalize") outcomes.set(body.match, body);
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ status: body.outcome ?? "ok" }));
});

async function bind(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

async function until(condition, timeout = 13_000) {
  const deadline = performance.now() + timeout;
  while (!(await condition())) {
    if (performance.now() > deadline) throw new Error("Arena load check timed out");
    await delay(50);
  }
}

function percentile(values, fraction) {
  const ordered = values.slice().sort((a, b) => a - b);
  return ordered[Math.max(0, Math.ceil(ordered.length * fraction) - 1)];
}

const appPort = await bind(app);
try {
  for (const count of [1, 3, 5]) {
    const reserve = createServer();
    const port = await bind(reserve);
    await new Promise((resolve) => reserve.close(resolve));
    const directory = await mkdtemp(join(tmpdir(), "zihin-arena-load-"));
    const endpoint = "http://127.0.0.1:" + port;
    // Windows has no catchable child SIGTERM. Emit the same signal event only in the test harness.
    const preload = "data:text/javascript,process.on('message',()=>{process.disconnect();process.emit('SIGTERM')})";
    const game = spawn(process.execPath, ["--import", preload, "out/arena-server/services/zihin-arenasi/index.js"], {
      stdio: ["ignore", "inherit", "inherit", "ipc"],
      env: {
        ...process.env, NODE_ENV: "production", ZIHIN_ARENA_PORT: String(port), ARENA_LISTEN_HOST: "127.0.0.1",
        ARENA_SHUTDOWN_GRACE_MS: "2500", ARENA_RESULTS_DIR: directory, ARENA_APP_URL: "http://127.0.0.1:" + appPort,
        ARENA_SERVICE_SECRET: service, ARENA_TICKET_SECRET: ticket,
      },
    });
    const exited = once(game, "exit");
    const request = (route, body) => fetch(endpoint + route, body
      ? { method: "POST", headers, body: JSON.stringify(body) } : { headers });
    const metric = async () => (await request("/arena-metrics")).json();
    const groups = [];
    const sessions = [];
    let driver;
    try {
      await until(async () => { try { return (await request("/ready")).ok; } catch { return false; } });
      for (let index = 0; index < count; index++) {
        const match = {
          id: randomUUID(), roomId: randomUUID(), owner: randomUUID().replaceAll("-", "").repeat(2), seconds: 60,
          settings: { mode: modes[index % modes.length], difficulty: "easy" },
          roster: Array.from({ length: 6 }, (_, slot) => ({
            slot, studentId: randomUUID(), name: "Room " + index + " · Player " + slot,
          })),
        };
        assert.equal((await request("/arena-control", { type: "open", match })).status, 204);
        const claims = match.roster.map(({ slot, studentId }) => ({ role: "player", slot, subject: studentId }));
        claims.push({ role: "spectator", slot: null, subject: match.owner });
        const members = await Promise.all(claims.map(async (claim) => {
          const grant = tickets.issueArenaTicket({ ...claim, match: match.id }, ticket);
          const client = new Client(endpoint, { headers: { Authorization: "Bearer " + grant } });
          client.auth.token = "";
          const room = await client.joinById(platform.matchRoomId(match.id), { match: match.id });
          room.reconnection.enabled = false;
          const view = { room, count: 0, tx: 0, rx: 0, rtt: [], seq: 0, slot: claim.slot };
          sessions.push(view);
          const transport = room.connection.transport;
          const send = transport.send.bind(transport);
          transport.send = (bytes) => { view.tx += bytes.byteLength; send(bytes); };
          transport.ws.addEventListener("message", (msg) => { view.rx += msg.data.byteLength ?? 0; });
          room.onMessage("match", (frame) => { view.frame = frame; view.count++; });
          room.onMessage("pong", (stamp) => view.rtt.push(performance.now() - stamp));
          room.send("sync");
          return view;
        }));
        groups.push({ match, members });
      }

      await until(() => groups.every(({ members }) => members.every(({ frame }) => frame?.phase === "playing")));
      for (const { match, members } of groups) {
        const spectator = members.at(-1).frame;
        assert.equal(spectator.players.filter((player) => player.online).length, 6);
        assert.equal(spectator.task, undefined);
        assert.equal(spectator.names[0], match.roster[0].name);
      }
      const original = groups[0].members[0].frame.players[0].position;
      const untouched = groups[1]?.members[0].frame.players[0].position;
      for (let step = 0; step < 10; step++) {
        const pilot = groups[0].members[0];
        pilot.room.send("move", { x: 1, y: 0, seq: ++pilot.seq });
        await delay(65);
      }
      assert.notDeepEqual(groups[0].members[0].frame.players[0].position, original);
      if (untouched) assert.deepEqual(groups[1].members[0].frame.players[0].position, untouched);

      const before = await metric();
      sessions.forEach((view) => { view.tx = view.rx = view.count = 0; });
      const start = performance.now();
      let beat = 0;
      driver = setInterval(() => {
        beat++;
        for (const view of sessions) {
          if (view.slot !== null) {
            const direction = (Math.floor(beat / 20) + view.slot) % 4;
            view.room.send("move", { x: [1, 0, -1, 0][direction], y: [0, 1, 0, -1][direction], seq: ++view.seq });
          }
          if (beat % 20 === 0) view.room.send("ping", performance.now());
        }
      }, 50);
      await delay(duration);
      clearInterval(driver);
      const elapsed = performance.now() - start;
      const after = await metric();
      const rtt = sessions.flatMap((view) => view.rtt);
      const total = (key) => sessions.reduce((sum, view) => sum + view[key], 0);
      assert.ok(sessions.every((view) => view.room.connection.isOpen && view.rx > 0 && view.rtt.length));
      console.log(JSON.stringify({
        rooms: count, connections: sessions.length, elapsedMs: Math.round(elapsed),
        cpuCorePercent: +((after.cpu.user + after.cpu.system - before.cpu.user - before.cpu.system) / elapsed / 10).toFixed(1),
        rssMiB: +(after.rss / 1048576).toFixed(1), tickP95Ms: +after.tickP95Ms.toFixed(3), tickMaxMs: +after.tickMaxMs.toFixed(3),
        eventLoopP95Ms: +after.eventLoopP95Ms.toFixed(2), tickCount: after.tickCount - before.tickCount,
        rttP50Ms: +percentile(rtt, .5).toFixed(2), rttP95Ms: +percentile(rtt, .95).toFixed(2),
        serverSendMbps: +(total("rx") * 8 / elapsed / 1000).toFixed(3), serverReceiveMbps: +(total("tx") * 8 / elapsed / 1000).toFixed(3),
        snapshotsPerSecondPerSeat: +(total("count") / sessions.length / elapsed * 1000).toFixed(1),
      }));

      if (process.platform === "win32") game.send("terminate");
      else { game.disconnect(); game.kill("SIGTERM"); }
      await until(async () => (await request("/ready")).status === 503);
      assert.equal((await request("/health")).status, 200);
      assert.equal((await request("/arena-control", { type: "open", match: { ...groups[0].match, id: randomUUID() } })).status, 503);
      const [code] = await exited;
      assert.equal(code, 0);
      for (const { match } of groups) {
        assert.equal(outcomes.get(match.id)?.outcome, "cancelled");
        assert.deepEqual(outcomes.get(match.id)?.scores, []);
      }
    } finally {
      clearInterval(driver);
      if (game.exitCode === null && game.signalCode === null) { game.kill("SIGKILL"); await exited; }
      for (const file of await readdir(directory)) await unlink(join(directory, file));
      await rmdir(directory);
    }
  }
} finally {
  app.closeAllConnections();
  app.close();
}
