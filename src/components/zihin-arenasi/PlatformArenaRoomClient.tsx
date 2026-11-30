"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { BASES } from "@/lib/zihin-arenasi/neon-city";
import { ARENA_DIFFICULTIES, ARENA_MODES } from "@/lib/zihin-arenasi/modes";
import { PLATFORM_API, STUDENT_ARENA, TEACHER_ARENA, type PlatformRoomView } from "@/lib/zihin-arenasi/platform";
import { arenaError, ArenaRequestError, platformApi } from "./platform-client";
import PlatformScoreTable from "./PlatformScoreTable";
import styles from "./platform.module.css";

const LiveMatch = dynamic(() => import("./PlatformArenaMatch"), { ssr: false });

export default function PlatformArenaRoomClient({ roomId, role }: { roomId: string; role: "teacher" | "student" }) {
  const [room, setRoom] = useState<PlatformRoomView>();
  const [selected, setSelected] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const url = `${PLATFORM_API}/rooms/${roomId}`;
  const teacher = role === "teacher";
  const back = teacher ? TEACHER_ARENA : STUDENT_ARENA;

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const value = await platformApi<PlatformRoomView>(selected ? `${url}?match=${encodeURIComponent(selected)}` : url, undefined, controller.signal);
        if (!controller.signal.aborted) {
          setRoom(value);
          timer = setTimeout(() => { void poll(); }, 2000);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ArenaRequestError && error.status >= 400 && error.status < 500) {
          setRoom(undefined);
          setMessage(arenaError(error));
        } else {
          setMessage(arenaError(error));
          timer = setTimeout(() => { void poll(); }, 4000);
        }
      }
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [url, selected, refresh]);

  async function action(data: object) {
    setMessage("");
    setNotice("");
    setBusy(true);
    try { await platformApi(url, data); }
    catch (error) { setMessage(arenaError(error)); }
    finally { setBusy(false); setRefresh((value) => value + 1); }
  }

  async function copy(code: string) {
    try { await navigator.clipboard.writeText(code); setNotice("Oda kodu kopyalandı."); }
    catch { setNotice("Oda kodunu ekrandan seçip kopyalayabilirsiniz."); }
  }

  if (!room) return <section className={styles.panel}><p role={message ? "alert" : "status"}>{message || "Arena odası yükleniyor…"}</p><Link href={back}>Arena girişine dön</Link></section>;
  const live = room.status === "playing" && room.provisioned && room.match?.status === "active";
  const waiting = room.status === "waiting" || room.status === "finished";
  const self = room.members.find((member) => member.slot === room.slot);
  const match = selected ? room.history.find((entry) => entry.id === selected) : room.match;
  const allReady = room.members.length >= 2 && room.members.every((member) => member.ready);

  return <div className={styles.room}>
    {live && room.match && <LiveMatch key={room.match.id} room={room} />}
    {(teacher || !live) && <section className={styles.panel}>
      <div className={styles.roomHeader}>
        <div><h2>Oda <span className={styles.code} data-testid="platform-arena-code">{room.code}</span></h2>
          <p>{ARENA_MODES[room.settings.mode].label} · {ARENA_DIFFICULTIES[room.settings.difficulty]} · {room.seconds} sn</p>
        </div>
        <Link href={back}>Arena girişine dön</Link>
      </div>
      {teacher && <div className={styles.actions}>
        <button type="button" onClick={() => void copy(room.code)}>Oda kodunu kopyala</button>
        {waiting && <button className={styles.primary} type="button" disabled={busy || !allReady} onClick={() => void action({ action: "start" })}>
          {room.status === "finished" ? "Rövanşı başlat" : "Maçı başlat"}
        </button>}
        {room.status === "playing" && !room.provisioned && <button type="button" disabled={busy} onClick={() => void action({ action: "start" })}>Oyun bağlantısını tamamla</button>}
        {room.status !== "closed" && <button type="button" disabled={busy} onClick={() => void action({ action: "close" })}>Odayı kapat</button>}
      </div>}
      {teacher && waiting && !allReady && <p>En az iki öğrenci katılıp herkes hazır olduğunda maç başlatılabilir.</p>}
      {!teacher && self && waiting && <div className={styles.actions}>
        <span>{BASES[self.slot].name} üs</span>
        <button type="button" className={styles.primary} disabled={busy} onClick={() => void action({ action: "ready", ready: !self.ready })}>
          {self.ready ? "Hazır değilim" : "Hazırım"}
        </button>
      </div>}
      {room.status === "closed" ? <p role="status">Oda kapatıldı.</p>
        : room.status === "playing" && !live ? <p role="status">Oyun servisi hazırlanıyor…</p> : null}
      {notice && <p role="status">{notice}</p>}
      {message && <p role="alert">{message}</p>}
      <h3>Öğrenciler · {room.members.length}/{room.capacity}</h3>
      <ul className={styles.list}>
        {room.members.map((student) => <li key={student.slot}>
          <span><span className={styles.dot} style={{ background: `#${BASES[student.slot].color.toString(16)}` }} /> {student.name}
            {student.slot === room.slot ? " (sen)" : ""} · {BASES[student.slot].name} üs{waiting ? (student.ready ? " · Hazır" : " · Bekliyor") : ""}
          </span>
          {teacher && student.studentId && room.status !== "closed" && <button type="button" disabled={busy}
            onClick={() => void action({ action: "kick", studentId: student.studentId })}>Odadan çıkar<span className="sr-only"> {student.name}</span></button>}
        </li>)}
      </ul>
    </section>}

    {(teacher && room.history.length > 0 || match?.status === "completed" || match?.status === "cancelled") && (
      <section className={styles.panel}>
        <h2>Maç sonuçları</h2>
        {teacher && <label>Geçmiş maç
          <select value={selected} onChange={(event) => setSelected(event.target.value)}>
            <option value="">Son maç</option>
            {room.history.filter((entry) => entry.status !== "active").map((entry) => <option key={entry.id} value={entry.id}>
              {new Date(entry.createdAt).toLocaleString("tr-TR")} · {entry.status === "completed" ? "Tamamlandı" : "İptal edildi"}
            </option>)}
          </select>
        </label>}
        {match?.status === "cancelled" && <p>Maç iptal edildi. Başarı sonucu kaydedilmedi.</p>}
        {match?.status === "active" && <p>Bu maç devam ediyor.</p>}
        {match?.finishedAt && <p>{new Date(match.finishedAt).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })} · {room.seconds} sn</p>}
        {room.results.length > 0 && <PlatformScoreTable results={room.results} showDetails={teacher} />}
      </section>
    )}
  </div>;
}
