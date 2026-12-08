import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { aiConfig, askJson } from '@/ai/client';
import {
  BANTER_SYSTEM,
  FALLBACK_BANTER,
  buildBanterPrompt,
  isAiScript,
  sanitizeBanter,
  type BanterLine,
  type BanterScript,
  type RunStats,
  type Speaker,
} from '@/ai/banter';
import type { Enemy } from '@/entities/Enemy';
import { Brute } from '@/entities/enemies/Brute';
import { Poker } from '@/entities/enemies/Poker';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { SpeechBubble, type BubbleAnchor, type BubbleStyle } from '@/ui/SpeechBubble';
import type { GameScene } from '@/scenes/GameScene';

/** Where the HUD tag gets its state from. */
export type BanterMode = 'loading' | 'ai' | 'classic';

/* -------------------------------------------- shared across restarts */

/**
 * The AI script survives a level restart (R or a game over retry), so a
 * restart never costs a second request. It is cleared when Level 4 is
 * entered fresh, so each new visit gets new lines.
 */
let cachedScript: BanterScript | null = null;
let inflight: Promise<BanterScript | null> | null = null;
let lastAttemptAt = -Infinity;
let mode: BanterMode = 'classic';

/** Current banter mode, for the HUD. */
export function banterMode(): BanterMode {
  return mode;
}

function setMode(next: BanterMode): void {
  mode = next;
  bus.emit('banter:mode', { mode: next });
}

/** Minimum gap between two requests (protects the free-tier rate limit). */
const RETRY_GAP_MS = 20_000;

/**
 * Ask the model for a fresh script. Never throws: every failure (offline,
 * no key, timeout, rate limit, bad JSON, bad lines) resolves to null.
 */
function requestScript(stats: RunStats): Promise<BanterScript | null> {
  if (inflight) return inflight;
  lastAttemptAt = Date.now();

  // Reasoning models (gpt-oss) spend tokens thinking before they answer:
  // keep the thinking short and leave room for the whole JSON reply.
  const reasoning = /gpt-oss/i.test(aiConfig().model) ? { reasoning_effort: 'low' } : undefined;
  const attempt = () =>
    askJson<Record<string, unknown>>(
      buildBanterPrompt(stats),
      (value): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value),
      { system: BANTER_SYSTEM, temperature: 0.9, maxTokens: 4000, extraBody: reasoning },
    ).then((value) => {
      if (!value) return null;
      const result = sanitizeBanter(value);
      return isAiScript(result) ? result.script : null;
    });

  // Retry once (models occasionally return broken JSON), then give up.
  inflight = attempt()
    .then((script) => script ?? attempt())
    .catch(() => null)
    .then((script) => {
      inflight = null;
      if (script) cachedScript = script;
      return script;
    });
  return inflight;
}

/* ------------------------------------------------------------- styles */

const CREW_NAMES = ['Patch', 'Bones', 'Scurvy Sam', 'One-Eyed Ned', 'Barnacle Bill', 'Salty Pete'];

const STYLE: Record<Speaker, Omit<BubbleStyle, 'name'>> = {
  rook: { nameColor: '#1f6fb2', fill: 0xfdf8ec, border: 0x2b5d8a, textColor: '#2a1a10' },
  crew: { nameColor: '#b3261e', fill: 0xf6e7c8, border: 0x7a2a1c, textColor: '#2a1a10' },
  boss: { nameColor: '#ffd27a', fill: 0x3a1a14, border: 0xc0392b, textColor: '#fff0dc' },
};

/** How long a line stays up: long enough to read, short enough to keep pace. */
function readMs(text: string): number {
  return Phaser.Math.Clamp(1300 + text.length * 50, 1900, 3800);
}

/* --------------------------------------------------------- the system */

/**
 * Level 4 "Old Crew, New Enemies": the traitor crew and Captain Rook trade
 * insults in speech bubbles while the fight goes on.
 *
 * - Hand-written banter is loaded instantly, so the level never waits.
 * - One background request asks the AI for a fresh, personalised script;
 *   if it arrives and passes validation it replaces the hand-written lines.
 * - Nothing here ever pauses the game or blocks input, and `update` is
 *   wrapped so a bug in the banter can only switch the banter off.
 */
export class BanterSystem {
  private readonly scene: GameScene;
  private script: BanterScript;
  private alive = true;
  private broken = false;

  private bubbles: SpeechBubble[] = [];
  private timers: Phaser.Time.TimerEvent[] = [];
  private busyUntil = 0;
  private nextScanAt = 0;
  private nextTauntAt = 0;

  private greeted = new Set<Poker>();
  private watched = new Map<Poker, { name: string }>();
  private greetIndex = 0;
  private defeatIndex = 0;
  private tauntIndex = 0;
  private crewCount = 0;

  private bossIntroDone = false;
  private bossEnrageDone = false;
  private victoryDone = false;
  /** While the AI is still answering, the first greeting waits a moment (scene clock). */
  private holdGreetingsMs = 0;
  private holdGreetingsUntil = -1;

  private unsubscribe: Array<() => void> = [];

  constructor(scene: GameScene, options: { restart: boolean }) {
    this.scene = scene;

    if (!options.restart) cachedScript = null;
    this.script = cachedScript ?? FALLBACK_BANTER;

    if (cachedScript) {
      setMode('ai');
    } else if (inflight || Date.now() - lastAttemptAt >= RETRY_GAP_MS) {
      setMode('loading');
      // Give the model a moment so the first guard can use its lines. The
      // hand-written ones take over if it is not back by then.
      this.holdGreetingsMs = 4000;
      void requestScript(this.stats()).then((script) => {
        if (!this.alive) return; // the level was left or restarted meanwhile
        if (script) this.script = script;
        setMode(script ? 'ai' : 'classic');
      });
    } else {
      setMode('classic');
    }

    this.unsubscribe.push(
      bus.on('lives:changed', ({ delta }) => {
        if (delta < 0) this.safely(() => this.onHeroHurt());
      }),
    );
  }

  /** Called every frame by the GameScene. */
  update(): void {
    // Everything here runs on the scene clock, the same clock as the timers.
    this.safely(() => this.tick(this.scene.time.now));
  }

  /** Close every bubble and stop listening. Called on scene shutdown. */
  destroy(): void {
    this.alive = false;
    this.clearSpeech();
    this.unsubscribe.forEach((off) => off());
    this.unsubscribe = [];
  }

  /* -------------------------------------------------------------- core */

  /** Banter is decoration: if anything in it throws, switch it off, never the game. */
  private safely(fn: () => void): void {
    if (!this.alive || this.broken) return;
    try {
      fn();
    } catch (error) {
      this.broken = true;
      this.clearSpeech();
      console.warn('[banter] disabled after an error:', error);
    }
  }

  private tick(time: number): void {
    if (this.holdGreetingsUntil < 0) this.holdGreetingsUntil = time + this.holdGreetingsMs;
    if (time < this.nextScanAt) return;
    this.nextScanAt = time + 100;

    const player = this.scene.player;
    const enemies = this.scene.groups.enemies.getChildren() as Enemy[];

    let brute: Brute | undefined;
    for (const enemy of enemies) {
      if (enemy instanceof Poker && enemy.alive && !this.watched.has(enemy)) {
        this.watched.set(enemy, { name: CREW_NAMES[this.crewCount++ % CREW_NAMES.length] ?? 'Crewman' });
      }
      if (enemy instanceof Brute) brute = enemy;
    }

    // 1. A guard went down: last words beat everything else.
    for (const [poker, info] of this.watched) {
      if (poker.alive && poker.active) continue;
      this.watched.delete(poker);
      const exchange = this.pick(this.script.crewDefeat, this.defeatIndex++);
      if (!exchange) continue;
      const spot = this.snapshot(poker);
      this.play(exchange, { crew: spot, crewName: info.name }, true);
      return;
    }

    // 2. The boss.
    if (brute) {
      if (!this.bossIntroDone && brute.awake && brute.alive) {
        this.bossIntroDone = true;
        this.play(this.script.bossIntro, { boss: brute }, true);
        return;
      }
      if (!this.bossEnrageDone && brute.isEnraged && brute.alive) {
        this.bossEnrageDone = true;
        this.play(this.script.bossEnrage, { boss: brute }, true);
        return;
      }
      if (!this.victoryDone && !brute.alive) {
        this.victoryDone = true;
        this.bossEnrageDone = true;
        const line: BanterLine = { speaker: 'rook', text: this.script.victory };
        this.schedule(700, () => this.play([line], {}, true));
        return;
      }
    }

    // 3. A guard spots Rook for the first time.
    if (time < this.busyUntil || player.dead) return;
    if (mode === 'loading' && time < this.holdGreetingsUntil) return;
    const range = GAME.TILE_SIZE;
    for (const [poker, info] of this.watched) {
      if (this.greeted.has(poker) || !poker.alive) continue;
      const dx = Math.abs(poker.x - player.x);
      const dy = Math.abs(poker.y - player.y);
      if (dx > range * 7 || dy > range * 3) continue;
      this.greeted.add(poker);
      const exchange = this.pick(this.script.greetings, this.greetIndex++);
      if (exchange) this.play(exchange, { crew: poker, crewName: info.name }, false);
      return;
    }
  }

  /** A guard gloats when the hero loses a heart near it. */
  private onHeroHurt(): void {
    const now = this.scene.time.now;
    if (now < this.busyUntil || now < this.nextTauntAt) return;
    const player = this.scene.player;
    if (!player) return;

    let nearest: Poker | undefined;
    let best = GAME.TILE_SIZE * 9;
    for (const [poker] of this.watched) {
      if (!poker.alive || !poker.active) continue;
      const d = Math.abs(poker.x - player.x);
      if (d < best) {
        best = d;
        nearest = poker;
      }
    }
    if (!nearest) return;

    const taunts = this.script.hitTaunts;
    const text = taunts[this.tauntIndex++ % taunts.length];
    if (!text) return;
    this.nextTauntAt = now + 4000;
    this.play([{ speaker: 'crew', text }], { crew: nearest, crewName: this.watched.get(nearest)?.name }, false);
  }

  /* ----------------------------------------------------------- speech */

  /**
   * Show the lines one after another. `interrupt` clears whatever is being
   * said first (a defeat or the boss should never wait in a queue).
   */
  private play(
    lines: BanterLine[],
    who: { crew?: BubbleAnchor; crewName?: string; boss?: BubbleAnchor },
    interrupt: boolean,
  ): void {
    if (interrupt) this.clearSpeech();
    else if (this.scene.time.now < this.busyUntil) return;

    let at = 0;
    for (const line of lines) {
      const anchor = line.speaker === 'rook' ? this.scene.player : line.speaker === 'boss' ? who.boss : who.crew;
      if (!anchor) continue;
      const name = line.speaker === 'rook' ? 'Captain Rook' : line.speaker === 'boss' ? 'The Brute' : (who.crewName ?? 'Crewman');
      const duration = readMs(line.text);
      this.schedule(at, () => {
        // Each new line replaces the previous bubble.
        this.bubbles.forEach((b) => b.close());
        this.bubbles = this.bubbles.filter((b) => b.isOpen);
        this.bubbles.push(new SpeechBubble(this.scene, anchor, line.text, { name, ...STYLE[line.speaker] }, duration));
      });
      at += duration + 150;
    }
    this.busyUntil = this.scene.time.now + at;
  }

  private schedule(delayMs: number, fn: () => void): void {
    const timer = this.scene.time.delayedCall(delayMs, () => this.safely(fn));
    this.timers.push(timer);
  }

  private clearSpeech(): void {
    this.timers.forEach((t) => t.remove(false));
    this.timers = [];
    this.bubbles.forEach((b) => b.close(true));
    this.bubbles = [];
    this.busyUntil = 0;
  }

  /* ---------------------------------------------------------- helpers */

  private pick<T>(list: T[], index: number): T | undefined {
    return list.length > 0 ? list[index % list.length] : undefined;
  }

  /** A fixed point where a fallen guard stood, so its last words stay put. */
  private snapshot(enemy: Enemy): BubbleAnchor {
    const top = enemy.body ? enemy.body.top : enemy.y - 40;
    return { x: enemy.x, y: top, active: true };
  }

  private stats(): RunStats {
    const hitsByLevel: Record<string, number> = {};
    for (const [id, n] of Object.entries(gameState.hitsByLevel)) {
      if (id === this.scene.levelDef.id || n <= 0) continue;
      hitsByLevel[getLevel(id)?.name ?? id] = n;
    }
    return { coins: gameState.coins, score: gameState.score, lives: gameState.lives, hitsByLevel };
  }
}
