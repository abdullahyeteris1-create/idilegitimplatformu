import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "@colyseus/sdk";
import { CloseCode } from "@colyseus/shared-types";

async function until(check, ms = 7000) {
  const deadline = performance.now() + ms;
  let value;
  while (!(value = check()) && performance.now() < deadline) await delay(20);
  assert.ok(value, "Timely server response");
  return value;
}

const probe = createServer();
await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
const { port } = probe.address();
await new Promise((resolve) => probe.close(resolve));
const server = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "--experimental-loader", "./tests/ts-alias-loader.mjs", "services/zihin-arenasi/index.ts"], {
  env: { ...process.env, ZIHIN_ARENA_PORT: String(port) },
  stdio: ["ignore", "pipe", "inherit"],
});
const client = new Client(`http://127.0.0.1:${port}`);
const sessions = [];
let started = false;
server.stdout.on("data", (text) => { if (String(text).includes("ws://127.0.0.1")) started = true; });

function observe(room) {
  const view = { room, sequence: 0, rx: 0, tx: 0, frames: new Map(), eventFrames: new Map() };
  const transport = room.connection.transport;
  const send = transport.send.bind(transport);
  transport.send = (bytes) => { view.tx += bytes.byteLength; send(bytes); };
  transport.ws.addEventListener("message", (message) => { view.rx += message.data.byteLength ?? 0; });
  room.onMessage("lobby", (value) => { view.lobby = value; });
  room.onMessage("match", (value) => {
    view.match = value;
    view.frames.set(value.revision, value);
    if (view.frames.size > 20) view.frames.delete(view.frames.keys().next().value);
    if (value.events.length) {
      view.eventFrames.set(value.revision, value);
      if (view.eventFrames.size > 32) view.eventFrames.delete(view.eventFrames.keys().next().value);
    }
  });
  room.onMessage("notice", () => {});
  room.onMessage("pong", (value) => { view.rtt = performance.now() - value; });
  room.onMessage("measure", (value) => { view.measure = value; });
  room.send("sync");
  sessions.push(view);
  return view;
}

function own(view) {
  return view.match?.players.find((entry) => entry.slot === view.lobby.slot);
}

async function createGroup(count, settings = { mode: "word", difficulty: "medium" }) {
  const identity = randomUUID();
  const host = observe(await client.create("zihin-arena", { identity, name: "Arena 1", capacity: count, seconds: 60, ...settings }));
  if (count === 2 && settings.mode === "word") await assert.rejects(client.joinById(host.room.roomId, { identity, name: "Kopya" }));
  const group = [host];
  for (let index = 1; index < count; index++) {
    group.push(observe(await client.joinById(host.room.roomId, { identity: randomUUID(), name: `Arena ${index + 1}` })));
  }
  await until(() => group.every((view) => view.lobby?.members.length === count));
  group.forEach((view) => view.room.send("ready"));
  await until(() => host.lobby.members.every((member) => member.ready));
  group.at(-1).room.send("start");
  // A peer cannot start the room.
  await delay(160);
  assert.equal(host.match, undefined);
  host.room.send("start");
  await until(() => group.every((view) => view.match?.phase === "countdown"));
  await until(() => group.every((view) => view.match?.phase === "playing"), 6000);
  assert.deepEqual(host.match.settings, settings);
  if (settings.mode === "word" || settings.mode === "attention") {
    assert.equal(new Set(group.map((view) => own(view).target)).size, count);
  }
  return group;
}

async function drive(group, destinations, reached, collect = false) {
  const timer = setInterval(() => group.forEach((view, index) => {
    const player = own(view);
    const goal = destinations[index];
    const x = goal.x - player.position.x;
    const y = goal.y - player.position.y;
    const length = Math.max(18, Math.hypot(x, y));
    view.room.send("move", { x: x / length, y: y / length, seq: ++view.sequence, pickup: collect && Math.hypot(x, y) <= 26 });
  }), 80);
  try { await until(reached); } finally {
    clearInterval(timer);
    group.forEach((view) => view.room.send("move", { x: 0, y: 0, seq: ++view.sequence }));
  }
}

async function checkMemoryRoom(mode, difficulty, count, wordsPerTask) {
  const group = await createGroup(count, { mode, difficulty });
  const revealed = group.map((view) => view.match.task);
  const homes = group.map((view) => own(view).position);
  assert.ok(revealed.every((task) => task.words.length === wordsPerTask));
  for (const view of group) {
    assert.ok(view.match.players.every((player) => player.task === undefined));
    assert.equal(view.match.cards.length, 20);
    assert.ok(view.match.cards.every((card) => !Object.hasOwn(card, "memoryWord")));
    view.room.send("move", { x: 1, y: 0, seq: ++view.sequence });
  }
  await delay(300);
  group.forEach((view, index) => assert.deepEqual(own(view).position, homes[index]));
  await until(() => group.every((view) => view.match.task.words === undefined), 12_000);

  const peer = group.at(-1);
  const token = peer.room.reconnectionToken;
  peer.room.reconnection.enabled = false;
  peer.room.connection.close(CloseCode.MAY_TRY_RECONNECT);
  await until(() => group[0].lobby.members.some((member) => member.slot === peer.lobby.slot && !member.connected));
  const resumed = observe(await client.reconnect(token));
  await until(() => resumed.match?.task && resumed.lobby);
  assert.equal(resumed.lobby.slot, peer.lobby.slot);
  assert.deepEqual(resumed.match.task, { id: revealed.at(-1).id, done: 0, total: wordsPerTask, revealSeconds: 0 });
  group[group.length - 1] = resumed;
  const goals = homes.map(({ x, y }) => ({ x: x + (x < 560 ? 22 : -22), y }));
  await drive(group, goals, () => group.every((view, index) => Math.abs(own(view).position.x - homes[index].x) > 8));
  console.log(`${mode}/${difficulty}: ${count} clients passed private reveal, synchronized clocks, movement and reconnect`);
}

async function checkAttentionRoom() {
  const group = await createGroup(2, { mode: "attention", difficulty: "hard" });
  const homes = group.map((view) => own(view).position);
  const targets = group.map((view) => own(view).target);
  const goals = group.map((view, index) => view.match.cards.find((card) => card.word === targets[index]).spawn);
  assert.ok(targets.every((target) => target.length === 6));
  goals.forEach(({ x, y }, index) => assert.ok(Math.hypot(x - homes[index].x, y - homes[index].y) >= 310));
  group.forEach((view, index) => assert.ok(view.match.cards.some((card) =>
    card.word === targets[index] && card.targetSlot === view.lobby.slot && card.reserved)));
  console.log("attention/hard: 2 clients received separate, distant reserved targets");
}

async function checkWordRooms() {
  const two = await createGroup(2);
  const [pilot, observer] = two;
  const initialPosition = own(pilot).position;
  pilot.room.send("move", { x: 1e6, y: 0, seq: 999 });
  pilot.room.send("move", { x: 0, y: 0, seq: 0, score: 999 });
  await delay(180);
  assert.deepEqual(own(pilot).position, initialPosition);
  assert.equal(own(pilot).score, 0);
  const cargo = pilot.match.cards.find((card) => card.targetSlot === pilot.lobby.slot && !card.reserved);
  await drive([pilot], [cargo.spawn], () => own(pilot).carryId === cargo.id, true);
  function near(goal, distance) {
    const { x, y } = own(pilot).position;
    return Math.hypot(x - goal.x, y - goal.y) < distance;
  }
  const crossing = { x: 280, y: 185 };
  await drive([pilot], [crossing], () => near(crossing, 15));
  const lane = { x: 280, y: 318 };
  const hitFrame = () => [...pilot.eventFrames.values()].find((frame) => frame.events.some((event) => event.type === "drop" && event.cardId === cargo.id));
  await drive([pilot], [lane], () => near(lane, 7) || hitFrame());
  const hit = await until(hitFrame, 12_000);
  const remoteHit = await until(() => observer.eventFrames.get(hit.revision));
  assert.deepEqual(remoteHit.events, hit.events);
  assert.deepEqual(remoteHit.cards[cargo.id], hit.cards[cargo.id]);
  assert.equal(hit.cards[cargo.id].location.kind, "ground");
  await Promise.all(two.map((view) => view.room.leave()));
  console.log("2-client lobby, duplicate identity, invalid input and synchronized collision/drop passed");

  const group = await createGroup(6);
  const host = group[0];
  const goals = group.map((view) => view.match.cards.find((card) => card.targetSlot === view.lobby.slot && card.reserved).spawn);
  const targets = group.map((view) => own(view).target);
  const homes = group.map((view) => own(view).position);
  await drive(group, goals, () => group.every((view) => own(view).carryId !== null), true);
  assert.equal(new Set(group.map((view) => own(view).carryId)).size, 6);

  const peer = group.pop();
  const old = own(peer);
  const token = peer.room.reconnectionToken;
  peer.room.reconnection.enabled = false;
  peer.room.connection.close(CloseCode.MAY_TRY_RECONNECT);
  await until(() => !host.lobby.members.find((member) => member.slot === peer.lobby.slot)?.connected);
  await until(() => {
    const dropped = host.match.cards[old.carryId];
    return dropped?.location.kind === "ground" && dropped.location.returnAt;
  });
  const resumed = observe(await client.reconnect(token));
  await until(() => resumed.match && resumed.lobby);
  assert.equal(resumed.lobby.slot, old.slot);
  assert.equal(own(resumed).target, old.target);
  assert.equal(own(resumed).score, old.score);
  assert.equal(own(resumed).carryId, null);
  assert.equal(host.lobby.members.length, 6);

  await drive(group, homes, () => group.every((view) => own(view).score === 100));
  group.forEach((view, index) => assert.notEqual(own(view).target, targets[index]));
  assert.equal(own(resumed).target, targets.at(-1));

  group.push(resumed);
  const before = group.map((view) => [view.rx, view.tx]);
  const stamp = performance.now();
  for (const view of group) view.room.send("ping", stamp);
  const keepMoving = setInterval(() => group.forEach((view) => view.room.send("move", { x: 0, y: 0, seq: ++view.sequence + 1000 })), 80);
  try { await delay(2000); } finally { clearInterval(keepMoving); }
  await until(() => group.every((view) => view.rtt !== undefined));
  const revision = [...host.frames.keys()].reverse().find((key) => group.every((view) => view.frames.has(key)));
  assert.ok(revision !== undefined);
  for (const view of group) {
    assert.deepEqual(view.frames.get(revision).vehicles, host.frames.get(revision).vehicles);
    assert.equal(view.frames.get(revision).elapsedMs, host.frames.get(revision).elapsedMs);
  }
  host.room.send("measure");
  await until(() => host.measure);
  console.log(JSON.stringify({
    clients: group.length,
    rttMs: group.map((view) => Number(view.rtt.toFixed(2))),
    payloadRxBytesPerSecond: group.map((view, index) => Math.round((view.rx - before[index][0]) / 2)),
    payloadTxBytesPerSecond: group.map((view, index) => Math.round((view.tx - before[index][1]) / 2)),
    tick: host.measure,
  }));

  await until(() => group.every((view) => view.match.phase === "finished"), 68_000);
  const signature = (view) => view.match.players.map(({ slot, score, correct, wrong }) => [slot, score, correct, wrong]);
  for (const view of group) {
    assert.deepEqual(signature(view), signature(host));
    assert.equal(view.match.elapsedMs, 60_000);
  }
  const terminalRevision = host.match.revision;
  host.room.send("move", { x: 1, y: 1, seq: 99_999 });
  await delay(250);
  assert.equal(host.match.revision, terminalRevision);
  group.forEach((view) => view.room.send("ready"));
  await until(() => host.lobby.members.every((member) => member.ready));
  host.room.send("start");
  await until(() => group.every((view) => view.match.match === 2 && view.match.phase === "countdown"));
  assert.ok(group.every((view) => own(view).score === 0));
  console.log("6-client motion, independent targets, drop/reconnect, clock, final results and rematch passed");
}

try {
  await until(() => started, 12_000);
  if (process.argv.includes("--modes")) {
    const checks = await Promise.allSettled([
      checkMemoryRoom("memory", "easy", 2, 3),
      checkMemoryRoom("sequence", "medium", 2, 4),
      checkAttentionRoom(),
    ]);
    const failures = checks.filter((check) => check.status === "rejected").map((check) => check.reason);
    if (failures.length) throw new AggregateError(failures, "Mixed-mode checks failed");
    await Promise.allSettled(sessions.filter((view) => view.room.connection.isOpen).map((view) => view.room.leave()));
    console.log("6-client mixed load across three concurrent rooms passed");
    await checkMemoryRoom("memory", "hard", 6, 7);
  } else {
    await checkWordRooms();
  }
} finally {
  await Promise.allSettled(sessions.filter((view) => view.room.connection.isOpen).map((view) => view.room.leave()));
  server.kill();
}
