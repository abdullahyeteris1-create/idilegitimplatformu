"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { ARENA_RESUME_KEY } from "@/lib/zihin-arenasi/network";
import ArenaPrototype from "./ArenaPrototype";
import styles from "./multiplayer.module.css";

const ArenaMultiplayer = dynamic(() => import("./ArenaMultiplayer"), { ssr: false });

export default function ArenaPreview() {
  const [online, setOnline] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (sessionStorage.getItem(ARENA_RESUME_KEY)) setOnline(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <>
      <nav className={styles.switcher} aria-label="Oyun biçimi">
        <button type="button" aria-pressed={!online} onClick={() => setOnline(false)}>Tek oyuncu</button>
        <button type="button" aria-pressed={online} onClick={() => setOnline(true)}>Çok oyunculu test</button>
      </nav>
      {online ? <ArenaMultiplayer /> : <ArenaPrototype />}
    </>
  );
}
