"use client";

import { Client, type Room } from "@colyseus/sdk";
import { useEffect, useMemo, useRef, useState } from "react";
import { PLATFORM_API, type PlatformRoomView } from "@/lib/zihin-arenasi/platform";
import { rankArena, type MatchSnapshot } from "@/lib/zihin-arenasi/network";
import ArenaPrototype from "./ArenaPrototype";
import type { ArenaFeed, NetworkGame } from "./network-motion";
import { arenaError, ArenaRequestError, platformApi } from "./platform-client";
import PlatformScoreTable from "./PlatformScoreTable";
import styles from "./platform.module.css";

type Ticket = { ticket: string; endpoint: string; roomId: string; match: string };

export default function PlatformArenaMatch({ room }: { room: PlatformRoomView }) {
  const feed = useRef<ArenaFeed>({ receivedAt: 0, connected: false });
  const socket = useRef<Room | null>(null);
  const [frame, setFrame] = useState<MatchSnapshot>();
  const [status, setStatus] = useState("Oyun servisine bağlanıyor…");
  const [retry, setRetry] = useState(0);
  const [retryable, setRetryable] = useState(false);
  const matchId = room.match?.id;
  const roomId = room.id;
  const network = useMemo<NetworkGame>(() => ({
    slot: room.slot, feed, send(packet) {
      if (room.slot !== null && feed.current.connected) socket.current?.send("move", packet);
    },
  }), [room.slot]);

  useEffect(() => {
    const controller = new AbortController();
    let active: Room | null = null;
    let finished = feed.current.current?.phase === "finished";
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let deadline = performance.now() + 30_000;

    function lost(message: string) {
      if (controller.signal.aborted || finished) return;
      feed.current = { ...feed.current, connected: false, previous: undefined, batches: [] };
      setStatus(message);
      if (performance.now() < deadline) retryTimer = setTimeout(() => { void connect(); }, 1750);
      else {
        setStatus("Oyun sunucusuna şu anda ulaşılamıyor. Bağlantınızı kontrol edip yeniden bağlanın.");
        setRetryable(true);
      }
    }

    async function connect() {
      if (controller.signal.aborted || finished) return;
      try {
        const grant = await platformApi<Ticket>(`${PLATFORM_API}/rooms/${roomId}/ticket`, {}, controller.signal);
        if (grant.match !== matchId || controller.signal.aborted) return;
        const client = new Client(grant.endpoint, { headers: { Authorization: `Bearer ${grant.ticket}` } });
        // Keep the ticket in the one matchmaking request header, outside the WebSocket URL.
        client.auth.token = "";
        const connection = await client.joinById(grant.roomId, { match: grant.match });
        if (controller.signal.aborted) { void connection.leave(); return; }
        connection.reconnection.enabled = false;
        active = socket.current = connection;
        feed.current = { receivedAt: 0, connected: true };
        setStatus("Bağlı");
        setRetryable(false);
        connection.onMessage("match", (value: MatchSnapshot) => {
          if (controller.signal.aborted || active !== connection) return;
          finished = value.phase === "finished";
          const previous = feed.current.current;
          if (previous && previous.revision >= value.revision) return;
          const receivedAt = performance.now();
          const batches = (feed.current.batches ?? []).filter((batch) => receivedAt - batch.receivedAt < 700);
          if (value.events.length) batches.push({ receivedAt, events: value.events });
          feed.current = { connected: true, previous, current: value, receivedAt, batches };
          setFrame((old) => !old || old.phase !== value.phase || old.players.some((player, index) =>
            player.score !== value.players[index]?.score || player.wrong !== value.players[index]?.wrong
            || player.correct !== value.players[index]?.correct || player.online !== value.players[index]?.online)
            ? value : old);
        });
        connection.onMessage("pong", (stamp: number) => {
          if (active === connection) setStatus("Bağlı · Gecikme " + Math.round(performance.now() - stamp) + " ms");
        });
        function disconnected() {
          if (active !== connection || controller.signal.aborted) return;
          active = socket.current = null;
          deadline = performance.now() + 30_000;
          lost("Bağlantı kesildi. Oturum yeniden doğrulanıyor…");
        }
        connection.onDrop(disconnected);
        connection.onLeave(disconnected);
        connection.send("sync");
        connection.send("ping", performance.now());
      } catch (error) {
        if (error instanceof ArenaRequestError && (error.status === 401 || error.status === 403)) {
          if (!controller.signal.aborted) setStatus(arenaError(error));
        } else lost("Oyun sunucusuna ulaşılamadı. Yeniden bağlanılıyor…");
      }
    }
    const delay = setTimeout(() => { void connect(); }, 0);
    const heartbeat = setInterval(() => active?.send("ping", performance.now()), 3000);
    return () => {
      controller.abort();
      clearTimeout(delay);
      clearTimeout(retryTimer);
      clearInterval(heartbeat);
      if (active) void active.leave();
      socket.current = null;
      feed.current = { receivedAt: 0, connected: false };
    };
  }, [roomId, matchId, retry]);

  const members = frame?.players.map((player) => ({
    slot: player.slot, name: frame.names?.[player.slot] ?? room.members.find((entry) => entry.slot === player.slot)?.name ?? "Öğrenci",
    connected: player.online === true, ready: false,
  })) ?? [];
  const results = frame ? rankArena(frame, members) : [];

  return <>
    <div className={styles.connection} role="status">{frame?.phase === "finished"
      ? "Maç tamamlandı. Sonuçlar kaydediliyor ve hazır olduğunda burada görünecek." : status}
      {retryable && <button type="button" onClick={() => { setRetryable(false); setRetry((value) => value + 1); }}>Yeniden bağlan</button>}
    </div>
    {frame && <div className={styles.live}>
      <ArenaPrototype network={network} initialSettings={room.settings} results={results} />
      <section className={styles.panel}>
        <h2>{frame.phase === "finished" ? "Maç sıralaması" : "Canlı sıralama"}</h2>
        <PlatformScoreTable results={results} online={members.filter(({ connected }) => connected).map(({ slot }) => slot)} live />
      </section>
    </div>}
  </>;
}
