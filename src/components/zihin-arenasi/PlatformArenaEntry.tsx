"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ARENA_DIFFICULTIES, ARENA_MODES, DEFAULT_ARENA_SETTINGS } from "@/lib/zihin-arenasi/modes";
import { MATCH_DURATIONS } from "@/lib/zihin-arenasi/network";
import { PLATFORM_API, STUDENT_ARENA, TEACHER_ARENA, type PlatformRoomSummary } from "@/lib/zihin-arenasi/platform";
import ModePicker from "./ModePicker";
import { arenaError, platformApi } from "./platform-client";
import styles from "./platform.module.css";

export default function PlatformArenaEntry({ role }: { role: "teacher" | "student" }) {
  const router = useRouter();
  const [settings, setSettings] = useState(DEFAULT_ARENA_SETTINGS);
  const [capacity, setCapacity] = useState(6);
  const [seconds, setSeconds] = useState(120);
  const [code, setCode] = useState("");
  const [rooms, setRooms] = useState<PlatformRoomSummary[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (role !== "teacher") return;
    const controller = new AbortController();
    void platformApi<{ rooms: PlatformRoomSummary[] }>(`${PLATFORM_API}/rooms`, undefined, controller.signal)
      .then((data) => setRooms(data.rooms)).catch((error) => { if (!controller.signal.aborted) setMessage(arenaError(error)); });
    return () => controller.abort();
  }, [role]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = role === "teacher"
        ? await platformApi<{ roomId: string }>(`${PLATFORM_API}/rooms`, { ...settings, capacity, seconds })
        : await platformApi<{ roomId: string }>(`${PLATFORM_API}/rooms/join`, { code });
      router.push(`${role === "teacher" ? TEACHER_ARENA : STUDENT_ARENA}/${response.roomId}`);
    } catch (error) { setMessage(arenaError(error)); setBusy(false); }
  }

  return (
    <div className={styles.grid}>
      {role === "teacher" ? (
        <form className={styles.panel} onSubmit={submit}>
          <h2>Oyun odası oluştur</h2>
          <ModePicker value={settings} onChange={setSettings} platform />
          <div className={styles.fields}>
            <label>Öğrenci kapasitesi<select value={capacity} onChange={(event) => setCapacity(Number(event.target.value))}>
              {[2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}
            </select></label>
            <label>Maç süresi<select value={seconds} onChange={(event) => setSeconds(Number(event.target.value))}>
              {MATCH_DURATIONS.map((n) => <option key={n} value={n}>{n} sn</option>)}
            </select></label>
          </div>
          <button className={styles.primary} disabled={busy}>{busy ? "Oda oluşturuluyor…" : "Oda oluştur"}</button>
          {message && <p role="alert">{message}</p>}
        </form>
      ) : <>
        <section className={styles.panel}>
          <h2>Tek Başına Oyna</h2>
          <p>Neon Şehir’de dört moddan birini seç ve kendi hızında oyna.</p>
          <Link className={styles.primary} href={`${STUDENT_ARENA}/tek-basina`}>Tek Başına Oyna</Link>
        </section>
        <form className={styles.panel} onSubmit={submit}>
          <h2>Çok Oyunculu Odaya Katıl</h2>
          <label>Altı haneli oda kodu
            <input required inputMode="numeric" autoComplete="off" pattern="[1-9][0-9]{5}" maxLength={6}
              value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} />
          </label>
          <button className={styles.primary} disabled={busy}>{busy ? "Katılınıyor…" : "Odaya katıl"}</button>
          {message && <p role="alert">{message}</p>}
        </form>
      </>}
      {role === "teacher" && <section className={styles.panel}>
        <h2>Arena odalarım</h2>
        {rooms.length ? <ul className={styles.list}>
          {rooms.map((room) => <li key={room.id}>
            <Link href={`${TEACHER_ARENA}/${room.id}`}>{room.code} · {ARENA_MODES[room.settings.mode].label} · {ARENA_DIFFICULTIES[room.settings.difficulty]}</Link>
          </li>)}
        </ul> : <p>Bu öğretmen oturumunda açılan odalar burada görünür.</p>}
      </section>}
    </div>
  );
}
