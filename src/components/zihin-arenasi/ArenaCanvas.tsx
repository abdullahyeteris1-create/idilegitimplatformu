"use client";

import Phaser from "phaser";
import { useEffect, useRef, type RefObject } from "react";
import { BASES, WORLD, type BaseSlot, type Point } from "@/lib/zihin-arenasi/neon-city";
import type { ArenaFrame } from "@/lib/zihin-arenasi/network";
import { DEFAULT_ARENA_SETTINGS, viewMemoryTask, type ArenaSettings, type TaskView } from "@/lib/zihin-arenasi/modes";
import { COUNTDOWN_MS, TICK_MS, createArena, findPickupCard, startArena, stepArena, type ArenaEvent, type ArenaInput, type ArenaPhase, type ArenaPlayer } from "@/lib/zihin-arenasi/simulation";
import { createNetworkMotion, type NetworkGame } from "./network-motion";
import { paintCard, paintCity, paintFeedback, paintPlayer, paintVehicle } from "./visuals";
import styles from "./arena.module.css";

const SLOT = 1;
const MOVEMENT_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

export type MatchView = {
  phase: ArenaPhase;
  seconds: number;
  countdown: number;
  target: string;
  score: number;
  correct: number;
  wrong: number;
  settings: ArenaSettings;
  task?: TaskView;
  completedTasks: number;
  longestTask: number;
  loaded: boolean;
  pickupWord?: string;
};

export type ArenaControls = { start: () => void; restart: () => void; pickup: () => void };

type Props = {
  controls: RefObject<ArenaControls | null>;
  touch: RefObject<ArenaInput>;
  onView: (snapshot: MatchView) => void;
  onEvent: (event: ArenaEvent) => void;
  network?: NetworkGame;
  settings?: ArenaSettings;
};

type CardView = {
  node: Phaser.GameObjects.Container;
  label: Phaser.GameObjects.Text;
  plate: Phaser.GameObjects.Graphics;
  carried: boolean;
  revealedAt: number;
};

export default function ArenaCanvas({ controls, touch, onView, onEvent, network, settings = DEFAULT_ARENA_SETTINGS }: Props) {
  const parentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parent = parentRef.current;
    if (!parent) return;

    let state = createArena([SLOT], Math.random, settings);
    const slot = network?.slot ?? SLOT;
    const spectator = network?.slot === null;
    const networkMotion = network && createNetworkMotion(network);
    let accumulator = 0;
    let previousView: MatchView | undefined;
    const pressed = new Set<string>();
    const events: ArenaEvent[] = [];
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let wasRevealing = false;
    let pickupPending = false;
    const resetInput = () => {
      pressed.clear();
      pickupPending = false;
      touch.current = { x: 0, y: 0 };
    };

    function revealing() {
      return network ? Boolean(network.feed.current.current?.task?.revealSeconds)
        : Boolean(state.players[0].task && state.players[0].task.revealUntil > state.elapsedMs);
    }

    function keyDown(event: KeyboardEvent) {
      if (spectator || (network ? network.feed.current.current?.phase : state.phase) !== "playing"
        || revealing() || event.ctrlKey || event.metaKey || event.altKey || (!MOVEMENT_KEYS.has(event.code) && event.code !== "KeyE")) return;
      event.preventDefault();
      if (event.code === "KeyE") {
        if (!event.repeat) pickupPending = true;
        return;
      }
      pressed.add(event.code);
    }
    function keyUp(event: KeyboardEvent) {
      pressed.delete(event.code);
    }
    function visibilityChanged() {
      if (document.hidden) resetInput();
    }
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", resetInput);
    document.addEventListener("visibilitychange", visibilityChanged);

    function syncHud(frame: ArenaFrame) {
      const self = spectator ? frame.players[0] : frame.players.find((player) => player.slot === slot);
      if (!self) return;
      const { score, correct, wrong, completedTasks = 0, longestTask = 0 } = self;
      const task = network ? network.feed.current.current?.task
        : viewMemoryTask(self.task, frame.elapsedMs, frame.phase === "playing");
      const view: MatchView = {
        phase: frame.phase,
        seconds: Math.ceil((frame.durationMs - frame.elapsedMs) / 1000),
        countdown: Math.ceil((COUNTDOWN_MS - frame.phaseMs) / 1000),
        target: task || spectator ? "" : self.target ?? state.target,
        score, correct, wrong, completedTasks, longestTask, task, settings: frame.settings, loaded: true,
        pickupWord: !spectator && frame.phase === "playing" && !task?.revealSeconds
          ? findPickupCard(frame.cards, self, frame.elapsedMs)?.word : undefined,
      };
      if (previousView && view.phase === previousView.phase && view.seconds === previousView.seconds
        && view.countdown === previousView.countdown && view.target === previousView.target
        && view.pickupWord === previousView.pickupWord && view.score === previousView.score && view.correct === previousView.correct && view.wrong === previousView.wrong
        && view.completedTasks === previousView.completedTasks && view.longestTask === previousView.longestTask
        && view.task?.id === previousView.task?.id && view.task?.done === previousView.task?.done
        && view.task?.revealSeconds === previousView.task?.revealSeconds) return;
      previousView = view;
      onView(view);
    }

    class NeonScene extends Phaser.Scene {
      private actors = new Map<BaseSlot, {
        sprite: Phaser.GameObjects.Graphics; shadow: Phaser.GameObjects.Graphics; burst: Phaser.GameObjects.Graphics;
        name?: Phaser.GameObjects.Text;
        stride: number; position?: Point; effect?: { event: ArenaEvent; time: number };
      }>();
      private pickupGlow!: Phaser.GameObjects.Graphics;
      private baseGlow!: Phaser.GameObjects.Graphics;
      private floatingScore!: Phaser.GameObjects.Text;
      private effect?: { event: ArenaEvent; time: number };
      private drops = new Map<number, { event: ArenaEvent; time: number }>();
      private cars: Phaser.GameObjects.Graphics[] = [];
      private cards: CardView[] = [];
      private home!: Phaser.GameObjects.Text;

      create() {
        paintCity(this);
        this.home = this.add.text(BASES[slot].x, BASES[slot].y + 57, "SENİN ÜSSÜN", {
          fontFamily: "Arial, sans-serif", fontSize: "15px", fontStyle: "bold", color: "#a5ebff",
          stroke: "#13223b", strokeThickness: 4,
        }).setOrigin(0.5).setDepth(BASES[slot].y).setVisible(!spectator);
        this.pickupGlow = this.add.graphics().setDepth(751);
        this.baseGlow = this.add.graphics().setDepth(-90);
        this.floatingScore = this.add.text(0, 0, "", {
          fontFamily: "Segoe UI, Arial, sans-serif", fontSize: "27px", fontStyle: "bold",
          stroke: "#18233a", strokeThickness: 5, resolution: 2,
        }).setOrigin(0.5).setDepth(1001);
        this.cars = state.vehicles.map(() => this.add.graphics());
        this.cameras.main.setBounds(0, 0, WORLD.width, WORLD.height);
        controls.current = {
          pickup: () => { if (!spectator) pickupPending = true; },
          start: () => { if (network) return; startArena(state); syncHud(state); },
          restart: () => {
            if (network) return;
            state = createArena([SLOT], Math.random, settings);
            accumulator = 0;
            this.resetVisuals();
            resetInput();
            startArena(state);
            syncHud(state);
          },
        };
        const first = network?.feed.current.current ?? state;
        this.draw(first, 0);
        syncHud(first);
      }

      private resetVisuals() {
        this.effect = undefined;
        this.drops.clear();
        for (const actor of this.actors.values()) {
          actor.effect = undefined;
          actor.position = undefined;
          actor.stride = 0;
        }
      }

      private cardVisual(id: number): CardView {
        if (this.cards[id]) return this.cards[id];
        const plate = this.add.graphics();
        const mode = network?.feed.current.current?.settings.mode ?? settings.mode;
        const label = this.add.text(5, 0, "", {
          fontFamily: mode === "attention" ? "Consolas, monospace" : "Segoe UI, Arial, sans-serif", fontSize: "21px", fontStyle: "bold",
          color: "#112842", resolution: 2,
        }).setOrigin(0.5);
        return this.cards[id] = { node: this.add.container(0, 0, [plate, label]), label, plate, carried: false, revealedAt: 0 };
      }

      private drawActor(player: ArenaPlayer, frame: ArenaFrame, time: number) {
        let actor = this.actors.get(player.slot);
        if (!actor) {
          actor = { sprite: this.add.graphics(), shadow: this.add.graphics(), burst: this.add.graphics().setDepth(900), stride: 0 };
          this.actors.set(player.slot, actor);
        }
        const active = player.online !== false;
        actor.sprite.setVisible(active);
        actor.shadow.setVisible(active);
        if (spectator) {
          actor.name ??= this.add.text(0, 0, "", {
            fontFamily: "Segoe UI, sans-serif", fontSize: "15px", fontStyle: "bold", color: "#ffffff",
            stroke: "#15233c", strokeThickness: 4, resolution: 2,
          }).setOrigin(0.5).setDepth(760);
          actor.name.setText(frame.names?.[player.slot] ?? "").setVisible(active).setPosition(player.position.x, player.position.y + 23);
        }
        if (actor.position && active) actor.stride += Math.min(30, Math.hypot(player.position.x - actor.position.x, player.position.y - actor.position.y)) / 9;
        actor.position = player.position;
        if (active) paintPlayer(actor.sprite, actor.shadow, player, frame.elapsedMs, actor.stride, motion.matches);
        const effect = actor.effect;
        const progress = effect ? (time - effect.time) / 700 : 1;
        actor.burst.setVisible(progress < 1);
        if (effect && progress < 1) {
          actor.burst.setPosition(effect.event.position.x, effect.event.position.y);
          paintFeedback(actor.burst, effect.event.type, progress, motion.matches);
        }
      }

      private draw(frame: ArenaFrame, time: number) {
        const player = spectator ? frame.players[0] : frame.players.find((entry) => entry.slot === slot);
        if (!player) return;
        const camera = this.cameras.main;
        const zoom = spectator ? Math.min(camera.width / WORLD.width, camera.height / WORLD.height)
          : Math.max(camera.width / WORLD.width, camera.height / WORLD.height);
        if (camera.zoom !== zoom) camera.setZoom(zoom);
        camera.centerOn(spectator ? WORLD.width / 2 : player.position.x, spectator ? WORLD.height / 2 : player.position.y);
        const carrying = !spectator && frame.phase === "playing" && player.carryId !== null;
        this.home.setAlpha(carrying ? 1 : 0.82);
        const base = BASES[slot];
        const pulse = motion.matches ? 0.5 : (Math.sin(time / 150) + 1) / 2;
        this.baseGlow.clear();
        if (carrying) {
          this.baseGlow.lineStyle(3, 0xffd476, 0.52 + pulse * 0.35).strokeCircle(base.x, base.y, 43 + pulse * 6);
        }
        frame.vehicles.forEach((car, index) => paintVehicle(this.cars[index], car));
        for (const [id, actor] of this.actors) {
          if (!frame.players.some((entry) => entry.slot === id)) {
            actor.sprite.setVisible(false);
            actor.shadow.setVisible(false);
            actor.burst.setVisible(false);
            actor.name?.setVisible(false);
          }
        }
        frame.players.forEach((entry) => this.drawActor(entry, frame, time));
        this.cards.slice(frame.cards.length).forEach((card) => card.node.setVisible(false));
        this.pickupGlow.clear();
        const pickup = !spectator && frame.phase === "playing" && !revealing()
          ? findPickupCard(frame.cards, player, frame.elapsedMs) : undefined;
        for (const card of frame.cards) {
          const visual = this.cardVisual(card.id);
          const { node, label, plate } = visual;
          const location = card.location;
          if (location.kind === "respawning") {
            node.setVisible(false);
            continue;
          }
          const carrier = location.kind === "carried" ? frame.players.find((entry) => entry.slot === location.slot) : undefined;
          const carried = location.kind === "carried";
          const point = location.kind === "carried" ? carrier?.position : location.position;
          if (!point) { node.setVisible(false); continue; }
          const hover = carried && !motion.matches ? Math.sin(time / 115) * 2 : 0;
          if (label.text !== card.word || !node.visible) visual.revealedAt = time;
          if (label.text !== card.word) {
            label.setFontSize(21).setText(card.word);
            if (label.width > 110) label.setFontSize(Math.floor(21 * 110 / label.width));
            paintCard(plate, label.width + 32, carried);
          } else if (visual.carried !== carried) {
            paintCard(plate, label.width + 32, carried);
          }
          visual.carried = carried;
          const age = time - visual.revealedAt;
          const arrived = motion.matches || carried || age > 220;
          const inaccessible = !spectator && !carried && card.reserved && card.targetSlot !== slot;
          node.setVisible(true).setAlpha((arrived ? 1 : 0.4 + age / 370) * (inaccessible ? 0.55 : 1)).setScale(arrived ? 1 : 0.94 + age / 3650);
          const drop = this.drops.get(card.id);
          const dropping = !motion.matches && drop?.event.cardId === card.id && drop.event.cardPosition
            && location.kind === "ground" && location.returnAt !== undefined && time - drop.time < 340;
          if (dropping) {
            const progress = (time - drop.time) / 340;
            const eased = 1 - (1 - progress) ** 2;
            const from = drop.event.position;
            node.setPosition(Phaser.Math.Linear(from.x, point.x, eased),
              Phaser.Math.Linear(from.y - 58, point.y, eased) - Math.sin(progress * Math.PI) * 22)
              .setDepth(999);
          } else {
            const top = camera.midPoint.y - camera.height / (2 * camera.zoom);
            const left = camera.midPoint.x - camera.width / (2 * camera.zoom);
            const labelX = !spectator && carrier?.slot === slot ? Phaser.Math.Clamp(point.x, left + label.width / 2 + 21,
              left + camera.width / camera.zoom - label.width / 2 - 21) : point.x;
            const labelY = carried ? Math.max(carrier?.slot === slot ? top + 22 : 0, point.y - 61 + hover) : point.y;
            node.setPosition(labelX, labelY).setDepth(carried ? 1000 : 750);
            if (card === pickup) {
              const width = label.width + 44;
              this.pickupGlow.lineStyle(2, 0xffe58d, 1).strokeRoundedRect(labelX - width / 2, labelY - 24, width, 48, 11);
            }
          }
        }
        this.drawFeedback(time);
      }

      private drawFeedback(time: number) {
        const effect = this.effect;
        const progress = effect ? (time - effect.time) / 700 : 1;
        this.floatingScore.setVisible(progress < 1 && effect?.event.points !== undefined);
        if (!effect || progress >= 1) return;
        const { event } = effect;
        const { x, y } = event.position;
        if (event.points !== undefined) {
          const score = event.points > 0 ? `+${event.points}` : event.points < 0 ? `−${-event.points}` : "0";
          this.floatingScore.setText(score).setColor(event.type === "correct" ? "#a8ffce" : "#ffadbc")
            .setPosition(x, y - 38 - (motion.matches ? 0 : progress * 35)).setAlpha(1 - progress * 0.9);
        }
      }

      update(time: number, delta: number) {
        const isRevealing = revealing();
        if (isRevealing && !wasRevealing) resetInput();
        wasRevealing = isRevealing;
        const axis = (positive: string, alternate: string) => Number(pressed.has(positive) || pressed.has(alternate));
        const keyboard = {
          x: axis("KeyD", "ArrowRight") - axis("KeyA", "ArrowLeft"),
          y: axis("KeyS", "ArrowDown") - axis("KeyW", "ArrowUp"),
        };
        const vector = keyboard.x || keyboard.y ? keyboard : touch.current;
        let frame: ArenaFrame = state;
        if (networkMotion) {
          const result = networkMotion.read({ ...vector, pickup: pickupPending }, performance.now(), delta);
          pickupPending = false;
          if (!result) return;
          if (result.changedMatch) this.resetVisuals();
          frame = result.frame;
          events.push(...result.events);
        } else {
          // Phaser pauses in hidden tabs. Bound catch-up after suspension.
          accumulator += Math.min(delta, 100);
          while (accumulator >= TICK_MS) {
            stepArena(state, { [SLOT]: { ...vector, pickup: pickupPending } }, events);
            pickupPending = false;
            accumulator -= TICK_MS;
          }
        }
        for (const event of events) {
          const actor = this.actors.get(event.slot);
          if (actor) actor.effect = { event, time };
          if (event.type === "drop" && event.cardId !== undefined) this.drops.set(event.cardId, { event, time });
          if (!spectator && event.slot === slot) {
            this.effect = { event, time };
            onEvent(event);
          }
        }
        events.length = 0;
        this.draw(frame, time);
        syncHud(frame);
      }
    }

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      backgroundColor: "#18223e",
      scale: { mode: Phaser.Scale.RESIZE, width: parent.clientWidth, height: parent.clientHeight },
      scene: NeonScene,
      banner: false,
      audio: { noAudio: true },
    });

    return () => {
      controls.current = null;
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", resetInput);
      document.removeEventListener("visibilitychange", visibilityChanged);
      resetInput();
      game.destroy(true);
    };
  }, [controls, onEvent, onView, touch, network, settings]);

  return <div ref={parentRef} className={styles.canvas} aria-hidden="true" />;
}
