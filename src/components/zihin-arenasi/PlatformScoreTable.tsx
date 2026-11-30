import { BASES, type BaseSlot } from "@/lib/zihin-arenasi/neon-city";
import type { SavedScore } from "@/lib/zihin-arenasi/platform";
import styles from "./platform.module.css";

export default function PlatformScoreTable({ results, online = [], live = false, showDetails = true }: {
  results: SavedScore[]; online?: BaseSlot[]; live?: boolean; showDetails?: boolean;
}) {
  return <div className={styles.tableWrap + (live ? " " + styles.liveTableWrap : "")}><table className={live ? styles.liveTable : undefined}>
    <thead><tr><th scope="col">Sıra</th><th scope="col">Öğrenci</th><th scope="col">Puan</th>
      <th scope="col">Doğru</th><th scope="col">Yanlış</th>
      {!live && showDetails && <><th scope="col">Doğruluk</th><th scope="col">Görev</th><th scope="col">En uzun</th></>}
    </tr></thead>
    <tbody>{results.map((score) => {
      const connected = !live || online.includes(score.slot);
      return <tr key={score.slot} data-online={connected}>
      <td>{score.rank}</td><th scope="row">
        <span className={styles.playerName}>
          <span className={styles.dot} aria-label={BASES[score.slot].name} style={{ background: `#${BASES[score.slot].color.toString(16)}` }} />
          <span className={styles.playerLabel}>{score.name}</span>
        </span>
        {live && !connected && <small aria-label="Bağlantısı kesildi">Bağlı değil</small>}
      </th>
      <td>{score.score}</td><td>{score.correct}</td><td>{score.wrong}</td>
      {!live && showDetails && <><td>%{score.accuracy}</td><td>{score.completedTasks}</td><td>{score.longestTask || "—"}</td></>}
    </tr>})}</tbody>
  </table></div>;
}
