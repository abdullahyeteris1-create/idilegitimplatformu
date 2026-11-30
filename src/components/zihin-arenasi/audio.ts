import type { ArenaSoundPreferences } from "@/lib/zihin-arenasi/sound-preferences";

export type ArenaSoundCue = "pickup" | "correct" | "wrong" | "hit" | "start" | "countdown" | "finish" | "win";

const CUES: Record<ArenaSoundCue, { notes: number[]; duration: number; wave: OscillatorType }> = {
  pickup: { notes: [659, 880], duration: 0.16, wave: "sine" },
  correct: { notes: [523, 659, 784, 1047], duration: 0.34, wave: "sine" },
  wrong: { notes: [260, 196], duration: 0.22, wave: "triangle" },
  hit: { notes: [180, 118], duration: 0.25, wave: "triangle" },
  start: { notes: [523, 659, 784], duration: 0.48, wave: "sine" },
  countdown: { notes: [440], duration: 0.12, wave: "sine" },
  finish: { notes: [392, 330], duration: 0.4, wave: "triangle" },
  win: { notes: [523, 659, 784, 1047, 1318], duration: 0.62, wave: "sine" },
};

export class ArenaAudio {
  private context?: AudioContext;
  private master?: GainNode;
  private effects?: GainNode;
  private ambience?: { nodes: OscillatorNode[]; gain: GainNode };
  private preferences?: ArenaSoundPreferences;

  async unlock() {
    if (typeof window === "undefined" || !window.AudioContext) return;
    this.context ??= new AudioContext();
    if (!this.master) {
      this.master = this.context.createGain();
      this.effects = this.context.createGain();
      this.effects.connect(this.master).connect(this.context.destination);
    }
    await this.context.resume();
    if (this.preferences) this.setPreferences(this.preferences);
  }

  setPreferences(preferences: ArenaSoundPreferences) {
    this.preferences = preferences;
    if (!this.context || !this.master || !this.effects) return;
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(preferences.master, now, 0.035);
    this.effects.gain.setTargetAtTime(preferences.effects, now, 0.035);
    if (preferences.ambience) this.startAmbience();
    else this.stopAmbience();
  }

  play(cue: ArenaSoundCue) {
    const context = this.context;
    if (!context || context.state !== "running" || !this.effects || !this.preferences?.master || !this.preferences.effects) return;
    const sound = CUES[cue];
    const start = context.currentTime + 0.012;
    const gap = Math.min(0.105, sound.duration / sound.notes.length);
    sound.notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const at = start + index * gap;
      const length = Math.min(0.2, sound.duration - index * gap);
      oscillator.type = sound.wave;
      oscillator.frequency.setValueAtTime(frequency, at);
      oscillator.connect(envelope).connect(this.effects!);
      envelope.gain.setValueAtTime(0.0001, at);
      envelope.gain.linearRampToValueAtTime(cue === "hit" || cue === "wrong" ? 0.12 : 0.09, at + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.035, length));
      oscillator.start(at);
      oscillator.stop(at + Math.max(0.04, length + 0.01));
    });
  }

  dispose() {
    this.stopAmbience();
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = undefined;
    this.master = undefined;
    this.effects = undefined;
  }

  private startAmbience() {
    if (!this.context || this.ambience) return;
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    gain.gain.value = 0.012;
    filter.connect(gain).connect(this.master!);
    const nodes = [98, 146.8, 196].map((frequency, index) => {
      const oscillator = this.context!.createOscillator();
      oscillator.type = index === 1 ? "triangle" : "sine";
      oscillator.frequency.value = frequency;
      oscillator.detune.value = index === 2 ? -7 : 4;
      oscillator.connect(filter);
      oscillator.start();
      return oscillator;
    });
    this.ambience = { nodes, gain };
  }

  private stopAmbience() {
    if (!this.ambience) return;
    this.ambience.nodes.forEach((node) => { try { node.stop(); } catch { /* already stopped */ } });
    this.ambience.gain.disconnect();
    this.ambience = undefined;
  }
}
