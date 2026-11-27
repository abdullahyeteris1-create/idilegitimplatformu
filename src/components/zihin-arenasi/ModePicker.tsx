import { ARENA_DIFFICULTIES, ARENA_MODES, type ArenaDifficulty, type ArenaMode, type ArenaSettings } from "@/lib/zihin-arenasi/modes";
import styles from "./mode-picker.module.css";

export default function ModePicker({ value, onChange, platform = false }: { value: ArenaSettings; onChange: (value: ArenaSettings) => void; platform?: boolean }) {
  return (
    <div className={`${styles.settings} ${platform ? styles.platform : ""}`}>
      <fieldset>
        <legend>Oyun modu</legend>
        <div className={styles.modes}>
          {(Object.keys(ARENA_MODES) as ArenaMode[]).map((mode) => (
            <button type="button" key={mode} aria-pressed={value.mode === mode} onClick={() => {
              if (mode !== value.mode) onChange({ ...value, mode });
            }}>
              <strong>{ARENA_MODES[mode].label}</strong><span>{ARENA_MODES[mode].description}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <label className={styles.difficulty}>Zorluk
        <select value={value.difficulty} onChange={(event) => onChange({ ...value, difficulty: event.target.value as ArenaDifficulty })}>
          {(Object.keys(ARENA_DIFFICULTIES) as ArenaDifficulty[]).map((difficulty) => (
            <option key={difficulty} value={difficulty}>{ARENA_DIFFICULTIES[difficulty]}</option>
          ))}
        </select>
      </label>
    </div>
  );
}
