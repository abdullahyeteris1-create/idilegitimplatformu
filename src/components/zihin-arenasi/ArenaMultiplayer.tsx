"use client";

import { Client, type Room } from "@colyseus/sdk";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { BASES, type BaseSlot } from "@/lib/zihin-arenasi/neon-city";
import { ARENA_PORT, ARENA_RESUME_KEY as RESUME_KEY, MATCH_DURATIONS, RECONNECT_SECONDS, rankArena, type LobbyView, type MatchSnapshot } from "@/lib/zihin-arenasi/network";
import { ARENA_DIFFICULTIES, ARENA_MODES, DEFAULT_ARENA_SETTINGS, isMemoryMode } from "@/lib/zihin-arenasi/modes";
import ArenaPrototype from "./ArenaPrototype";
import ModePicker from "./ModePicker";
import type { ArenaFeed, NetworkGame } from "./network-motion";
import styles from "./multiplayer.module.css";

const IDENTITY_KEY = "idil.arena.identity";
const EMPTY_FEED: ArenaFeed = { receivedAt: 0, connected: false };

function makeClient() {
  return new Client(`http://127.0.0.1:${ARENA_PORT}`);
}

function SlotColor({ slot }: { slot: BaseSlot }) {
  return <span aria-label={BASES[slot].name} className={styles.dot} style={{ background: `#${BASES[slot].color.toString(16)}` }} />;
}

export default function ArenaMultiplayer() {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [capacity, setCapacity] = useState(2);
  const [seconds, setSeconds] = useState(120);
  const [settings, setSettings] = useState(DEFAULT_ARENA_SETTINGS);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [lobby, setLobby] = useState<LobbyView>();
  const [match, setMatch] = useState<MatchSnapshot>();
  const [lobbyMatch, setLobbyMatch] = useState<number>();
  const [status, setStatus] = useState<"online" | "reconnecting" | "offline">("offline");
  const [latency, setLatency] = useState<number>();
  const connection = useRef<Room | null>(null);
  const requests = useRef({ id: 0 });
  const feed = useRef<ArenaFeed>(EMPTY_FEED);

  const bind = useCallback((room: Room) => {
    connection.current = room;
    feed.current = { ...EMPTY_FEED, connected: true };
    setStatus("online");
    setLatency(undefined);
    sessionStorage.setItem(RESUME_KEY, room.reconnectionToken);
    room.reconnection.minUptime = 0;
    room.reconnection.maxRetries = 24;
    room.reconnection.maxDelay = 2200;
    room.onMessage("lobby", (value: LobbyView) => setLobby(value));
    room.onMessage("notice", (value: string) => setNotice(value));
    room.onMessage("pong", (stamp: number) => setLatency(Math.max(0, Math.round(performance.now() - stamp))));
    room.onMessage("match", (value: MatchSnapshot) => {
      const previous = feed.current.current;
      if (previous && value.revision <= previous.revision && feed.current.connected) return;
      const receivedAt = performance.now();
      const batches = previous?.match === value.match
        ? (feed.current.batches ?? []).filter((batch) => receivedAt - batch.receivedAt < 700)
        : [];
      if (value.events.length) batches.push({ receivedAt, events: value.events });
      feed.current = { connected: true, previous, current: value, receivedAt, batches };
      setMatch((old) => {
        if (!old || old.match !== value.match || old.phase !== value.phase || old.players.length !== value.players.length
          || old.players.some((player, index) => {
            const next = value.players[index];
            return player.score !== next.score || player.correct !== next.correct || player.wrong !== next.wrong;
          })) return value;
        return old;
      });
    });
    room.onDrop(() => {
      feed.current = { ...feed.current, connected: false, previous: undefined, batches: [] };
      setStatus("reconnecting");
      setLatency(undefined);
    });
    room.onReconnect(() => {
      feed.current = { ...feed.current, connected: true, previous: undefined };
      queueMicrotask(() => {
        if (connection.current !== room) return;
        sessionStorage.setItem(RESUME_KEY, room.reconnectionToken);
        setStatus("online");
        room.send("sync");
      });
    });
    room.onLeave(() => {
      if (connection.current !== room) return;
      connection.current = null;
      sessionStorage.removeItem(RESUME_KEY);
      feed.current = EMPTY_FEED;
      setStatus("offline");
      setLobby(undefined);
      setMatch(undefined);
      setNotice("Oda bağlantısı sona erdi.");
    });
    room.send("sync");
    room.send("ping", performance.now());
  }, []);

  useEffect(() => {
    const request = requests.current;
    const resume = window.setTimeout(() => {
      const token = sessionStorage.getItem(RESUME_KEY);
      if (!token) return;
      const id = ++request.id;
      setBusy(true);
      void makeClient().reconnect(token).then((room) => {
        if (id === request.id) bind(room);
        else void room.leave();
      }).catch(() => {
        if (id !== request.id) return;
        sessionStorage.removeItem(RESUME_KEY);
        setNotice("Önceki oda bağlantısı geri alınamadı.");
      }).finally(() => { if (id === request.id) setBusy(false); });
    }, 0);
    const timer = window.setInterval(() => {
      if (feed.current.connected) connection.current?.send("ping", performance.now());
    }, 2000);
    return () => {
      ++request.id;
      window.clearTimeout(resume);
      window.clearInterval(timer);
      const room = connection.current;
      connection.current = null;
      if (room) void room.leave();
      if (room) sessionStorage.removeItem(RESUME_KEY);
    };
  }, [bind]);

  function leave() {
    const room = connection.current;
    connection.current = null;
    sessionStorage.removeItem(RESUME_KEY);
    if (room) void room.leave();
    feed.current = EMPTY_FEED;
    setLobby(undefined);
    setMatch(undefined);
    setLobbyMatch(undefined);
    setStatus("offline");
    setNotice("");
  }

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || connection.current) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const joining = submitter instanceof HTMLButtonElement && submitter.value === "join";
    if (!name.trim() || (joining && !/^\d{6}$/.test(code))) {
      setNotice("Oyuncu adını ve katılmak için altı haneli kodu gir.");
      return;
    }
    setNotice("");
    setBusy(true);
    const id = ++requests.current.id;
    const identity = sessionStorage.getItem(IDENTITY_KEY) ?? crypto.randomUUID();
    sessionStorage.setItem(IDENTITY_KEY, identity);
    try {
      const client = makeClient();
      const room = await (joining ? client.joinById(code, { name, identity }) : client.create("zihin-arena", { name, identity, capacity, seconds, ...settings }));
      if (requests.current.id !== id) { void room.leave(); return; }
      bind(room);
    } catch (error) {
      if (requests.current.id !== id) return;
      const message = error instanceof Error ? error.message : "";
      setNotice(message.includes("zaten bir koltuğu") ? message : joining
        ? "Odaya katılınamadı. Kodu ve boş koltuk olduğunu kontrol et."
        : "Oda açılamadı. Yerel oyun sunucusunun çalıştığını kontrol et.");
    } finally {
      if (requests.current.id === id) setBusy(false);
    }
  }

  const slot = lobby?.slot;
  const network = useMemo<NetworkGame | undefined>(() => slot === undefined ? undefined : ({
    slot, feed, send(packet) { if (feed.current.connected) connection.current?.send("move", packet); },
  }), [slot]);

  if (!lobby) {
    return <main className={styles.hall}>
      <section className={styles.panel} aria-label="Çok oyunculu lobi">
        <h1>Zihin Arenası</h1><p>Neon Şehir · Çok oyunculu test</p>
        <form onSubmit={enter} className={styles.form}>
          <label>Oyuncu adı<input value={name} required maxLength={22} autoComplete="off" onChange={(event) => setName(event.target.value)} /></label>
          <div className={styles.options}>
            <label>Kapasite<select value={capacity} onChange={(event) => setCapacity(Number(event.target.value))}>{[2, 3, 4, 5, 6].map((count) => <option key={count}>{count}</option>)}</select></label>
            <label>Maç süresi<select value={seconds} onChange={(event) => setSeconds(Number(event.target.value))}>{MATCH_DURATIONS.map((duration) => <option key={duration} value={duration}>{duration} sn</option>)}</select></label>
          </div>
          <ModePicker value={settings} onChange={setSettings} />
          <button type="submit" disabled={busy} value="create">Oda oluştur</button>
          <label>Altı haneli oda kodu<input value={code} inputMode="numeric" maxLength={6} autoComplete="off" onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} /></label>
          <button type="submit" disabled={busy} value="join">Odaya katıl</button>
        </form>
        {busy && <p role="status">Bağlanıyor…</p>}
        {notice && <p className={styles.notice} role="status">{notice}</p>}
      </section>
    </main>;
  }

  const own = lobby.members.find((member) => member.slot === lobby.slot);
  const results = match ? rankArena(match, lobby.members) : [];
  const inGame = match && (match.phase !== "finished" || match.match !== lobbyMatch);
  const enoughReady = lobby.members.filter((member) => member.connected).length >= 2
    && lobby.members.every((member) => !member.connected || member.ready);
  return (
    <div className={styles.online}>
      <div className={styles.connection}>
        <span>Oda <strong data-testid="arena-code">{lobby.code}</strong></span>
        <span role="status">{status === "reconnecting" ? "Yeniden bağlanıyor · en fazla " + RECONNECT_SECONDS + " sn" : latency === undefined ? "Bağlı" : "Bağlı · Gecikme " + latency + " ms"}</span>
        <button type="button" onClick={leave}>Odadan ayrıl</button>
      </div>
      {inGame && network && match ? (
        <div className={styles.gameGrid}>
          <ArenaPrototype network={network} initialSettings={lobby.settings} onRoom={() => setLobbyMatch(match.match)} results={results} />
          <section className={styles.ranking} aria-label={match.phase === "finished" ? "Maç sıralaması" : "Canlı sıralama"}>
            <h2>{match.phase === "finished" ? "Maç sıralaması" : "Canlı sıralama"}</h2>
            <table><thead><tr><th>Derece</th><th>Oyuncu</th><th>Puan</th><th>Doğru</th><th>Yanlış</th></tr></thead>
              <tbody>{results.map((entry) => <tr key={entry.slot}>
                <td>{entry.rank}</td><th scope="row"><SlotColor slot={entry.slot} /> {entry.name}
                  {match.phase === "finished" && <small className={styles.resultDetails}>
                    %{entry.accuracy} doğruluk · {entry.completedTasks} görev
                    {isMemoryMode(match.settings.mode) && ` · En uzun ${entry.longestTask}`}
                  </small>}
                </th><td>{entry.score}</td><td>{entry.correct}</td><td>{entry.wrong}</td>
              </tr>)}</tbody>
            </table>
          </section>
        </div>
      ) : (
        <main className={styles.hall}><section className={styles.panel}>
          <h1>Neon Şehir lobisi</h1>
          <p>{lobby.members.filter((member) => member.connected).length}/{lobby.capacity} oyuncu · {lobby.seconds} sn</p>
          <p><strong>{ARENA_MODES[lobby.settings.mode].label} · {ARENA_DIFFICULTIES[lobby.settings.difficulty]}</strong><br />{ARENA_MODES[lobby.settings.mode].description}</p>
          <ul className={styles.members}>
            {lobby.members.map((member) => <li key={member.slot}>
              <span><SlotColor slot={member.slot} /> {member.name}{member.slot === lobby.owner ? " · Oda sahibi" : ""}</span>
              <span>{!member.connected ? "Bağlantı kesildi" : member.ready ? "Hazır" : "Bekliyor"}</span>
            </li>)}
          </ul>
          <div className={styles.options}>
            <button type="button" disabled={status !== "online"} onClick={() => connection.current?.send("ready")}>{own?.ready ? "Hazır değilim" : "Hazırım"}</button>
            {lobby.owner === lobby.slot && <button type="button" disabled={status !== "online" || !enoughReady} onClick={() => connection.current?.send("start")}>Maçı başlat</button>}
          </div>
          {notice && <p className={styles.notice} role="status">{notice}</p>}
        </section></main>
      )}
    </div>
  );
}
