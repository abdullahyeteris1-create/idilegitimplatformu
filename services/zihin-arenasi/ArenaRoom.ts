import { randomInt } from "node:crypto";
import { Room, ServerError, type Client } from "@colyseus/core";
import { BASES, type BaseSlot } from "../../src/lib/zihin-arenasi/neon-city";
import { createNetworkArena, disconnectArenaPlayer, startArena, stepArena, type ArenaEvent, type ArenaInputs, type ArenaState } from "../../src/lib/zihin-arenasi/simulation";
import { MATCH_DURATIONS, RECONNECT_SECONDS, SERVER_TICK_MS, SNAPSHOT_MS, makeMatchFrame, parseMovement, type ArenaMember, type MatchSnapshot, type MovementPacket } from "../../src/lib/zihin-arenasi/network";
import { DEFAULT_ARENA_SETTINGS, validArenaSettings } from "../../src/lib/zihin-arenasi/modes";

type Options = { name?: unknown; identity?: unknown; capacity?: unknown; seconds?: unknown; mode?: unknown; difficulty?: unknown };
type Seat = ArenaMember & {
  identity: string;
  ack: number;
  packet?: MovementPacket;
  pickupRequested?: boolean;
  lastInput: number;
  reservedUntil?: number;
};

const activeCodes = new Set<string>();

export class ArenaRoom extends Room {
  maxMessagesPerSecond = 35;
  private seats = new Map<string, Seat>();
  private owner?: BaseSlot;
  private seconds = 120;
  private settings = DEFAULT_ARENA_SETTINGS;
  private game?: ArenaState;
  private events: ArenaEvent[] = [];
  private revision = 0;
  private match = 0;
  private accumulated = 0;
  private ticks = 0;
  private tickCpuMs = 0;
  private maxTickCpuMs = 0;

  onCreate(options: Options) {
    const { capacity, seconds } = options;
    const settings = validArenaSettings(options.mode === undefined ? DEFAULT_ARENA_SETTINGS.mode : options.mode,
      options.difficulty === undefined ? DEFAULT_ARENA_SETTINGS.difficulty : options.difficulty);
    if (typeof capacity !== "number" || !Number.isInteger(capacity) || capacity < 2 || capacity > 6
      || !MATCH_DURATIONS.some((duration) => duration === seconds) || !settings) throw new ServerError(4210, "Oda ayarları geçersiz.");
    this.maxClients = capacity;
    this.seconds = seconds as number;
    this.settings = settings;
    do { this.roomId = String(randomInt(100000, 1000000)); } while (activeCodes.has(this.roomId));
    activeCodes.add(this.roomId);
    this.onMessage("sync", (client) => this.sendCurrent(client));
    this.onMessage("ping", (client, stamp: unknown) => {
      if (typeof stamp === "number" && Number.isFinite(stamp)) client.send("pong", stamp);
    });
    this.onMessage("ready", (client) => {
      const seat = this.seats.get(client.sessionId);
      if (!seat || (this.game && this.game.phase !== "finished")) return;
      seat.ready = !seat.ready;
      this.publishLobby();
    });
    this.onMessage("start", (client) => this.startMatch(client));
    this.onMessage("move", (client, packet: unknown) => this.receiveInput(client, packet));
    this.onMessage("measure", (client) => client.send("measure", {
      ticks: this.ticks, meanTickMs: this.ticks ? this.tickCpuMs / this.ticks : 0, maxTickMs: this.maxTickCpuMs,
    }));
    this.setSimulationInterval((delta) => this.advance(delta), SERVER_TICK_MS);
  }

  onJoin(client: Client, options: Options) {
    const identity = options.identity;
    const name = typeof options.name === "string" ? options.name.trim().normalize("NFC") : "";
    if (typeof identity !== "string" || !/^[a-f\d-]{36}$/i.test(identity) || !name || name.length > 22 || /[\p{C}]/u.test(name)) {
      throw new ServerError(4210, "Oyuncu adı veya yerel kimlik geçersiz.");
    }
    const seats = [...this.seats.values()];
    if (seats.some((seat) => seat.identity === identity)) throw new ServerError(4210, "Bu yerel kimliğin odada zaten bir koltuğu var.");
    const slot = BASES.findIndex((_, index) => !seats.some((seat) => seat.slot === index));
    if (slot < 0 || seats.length >= this.maxClients || this.game) throw new ServerError(4210, "Oda dolu veya maç başlamış.");
    this.owner ??= slot as BaseSlot;
    this.seats.set(client.sessionId, { name, identity, slot: slot as BaseSlot, ready: false, connected: true, ack: 0, lastInput: 0 });
    this.publishLobby();
  }

  onDrop(client: Client) {
    const seat = this.seats.get(client.sessionId);
    if (seat) seat.reservedUntil = performance.now() + RECONNECT_SECONDS * 1000;
    this.markOffline(client);
    // Colyseus retains the authenticated connection session while this promise is pending.
    this.allowReconnection(client, RECONNECT_SECONDS).catch(() => undefined);
  }

  onReconnect(client: Client) {
    const seat = this.seats.get(client.sessionId);
    if (!seat) { client.leave(); return; }
    seat.connected = true;
    seat.reservedUntil = undefined;
    const player = this.game?.players.find((entry) => entry.slot === seat.slot);
    if (player) player.online = true;
    this.publishLobby();
    this.sendCurrent(client);
  }

  onLeave(client: Client) {
    this.markOffline(client);
    const seat = this.seats.get(client.sessionId);
    if (!seat) return;
    seat.reservedUntil = undefined;
    if (!this.game) this.seats.delete(client.sessionId);
    if (this.owner === seat.slot) this.owner = [...this.seats.values()].find((member) => member.connected)?.slot;
    this.publishLobby();
  }

  onDispose() { activeCodes.delete(this.roomId); }

  private markOffline(client: Client) {
    const seat = this.seats.get(client.sessionId);
    if (!seat || !seat.connected) return;
    seat.connected = false;
    seat.ready = false;
    seat.packet = undefined; seat.pickupRequested = false;
    if (this.game) disconnectArenaPlayer(this.game, seat.slot, this.events);
    this.publishLobby();
  }

  private startMatch(client: Client) {
    if (this.game && this.game.phase !== "finished") return;
    const owner = this.seats.get(client.sessionId);
    if (!owner?.connected || owner.slot !== this.owner) return;
    const seats = [...this.seats.values()].filter((seat) => seat.connected);
    if (seats.length < 2 || seats.some((seat) => !seat.ready)) {
      client.send("notice", "Başlamak için en az iki oyuncu hazır olmalı.");
      return;
    }
    if ([...this.seats.values()].some((seat) => !seat.connected && (seat.reservedUntil ?? 0) > performance.now())) {
      client.send("notice", "Bir oyuncunun yeniden bağlanması bekleniyor.");
      return;
    }
    void this.lock();
    this.game = createNetworkArena(seats.map((seat) => seat.slot), this.seconds * 1000, Math.random, this.settings);
    this.match++;
    this.events.length = 0;
    this.accumulated = 0;
    this.ticks = 0;
    this.tickCpuMs = 0;
    this.maxTickCpuMs = 0;
    for (const seat of seats) { seat.packet = undefined; seat.pickupRequested = false; seat.ready = false; }
    startArena(this.game);
    this.publishLobby();
    this.publishSnapshot();
  }

  private receiveInput(client: Client, value: unknown) {
    const seat = this.seats.get(client.sessionId);
    if (!seat?.connected || this.game?.phase !== "playing" || !value || typeof value !== "object") return;
    const packet = parseMovement(value, seat.packet?.seq ?? seat.ack);
    if (!packet) return;
    seat.packet = packet;
    seat.pickupRequested ||= packet.pickup === true;
    seat.lastInput = performance.now();
  }

  private advance(delta: number) {
    if (!this.game || this.game.phase === "finished") return;
    this.accumulated += Math.min(delta, 250);
    while (this.accumulated >= SERVER_TICK_MS) {
      this.accumulated -= SERVER_TICK_MS;
      const started = performance.now();
      const inputs: ArenaInputs = Object.fromEntries([...this.seats.values()]
        .filter((seat) => seat.connected && seat.packet && started - seat.lastInput < 250)
        .map((seat) => {
          seat.ack = seat.packet!.seq;
          const pickup = seat.pickupRequested;
          seat.pickupRequested = false;
          return [seat.slot, { ...seat.packet!, pickup }];
        }));
      stepArena(this.game, inputs, this.events, SERVER_TICK_MS);
      this.ticks++;
      const cpu = performance.now() - started;
      this.tickCpuMs += cpu;
      this.maxTickCpuMs = Math.max(this.maxTickCpuMs, cpu);
      if (this.ticks % (SNAPSHOT_MS / SERVER_TICK_MS) === 0 || this.game.elapsedMs >= this.game.durationMs) this.publishSnapshot();
      if (this.game.elapsedMs >= this.game.durationMs) break;
    }
  }

  private sendLobby(client: Client) {
    const seat = this.seats.get(client.sessionId);
    if (!seat) return;
    client.send("lobby", {
      code: this.roomId, capacity: this.maxClients, seconds: this.seconds, owner: this.owner ?? seat.slot, slot: seat.slot,
      settings: this.settings,
      members: [...this.seats.values()].map(({ slot, name, ready, connected }) => ({ slot, name, ready, connected })),
    });
  }

  private sendCurrent(client: Client) {
    this.sendLobby(client);
    if (this.game) this.sendSnapshot(client, []);
  }

  private publishLobby() { for (const client of this.clients) this.sendLobby(client); }

  private publishSnapshot() {
    this.revision++;
    for (const client of this.clients) this.sendSnapshot(client, this.events);
    this.events.length = 0;
  }

  private sendSnapshot(client: Client, events: ArenaEvent[]) {
    const seat = this.seats.get(client.sessionId);
    if (!this.game || !seat) return;
    const snapshot: MatchSnapshot = {
      ...makeMatchFrame(this.game, seat.slot), revision: this.revision, match: this.match, ack: seat.ack, events,
    };
    client.send("match", snapshot);
  }
}
