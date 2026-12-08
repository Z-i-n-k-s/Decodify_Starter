import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { Coin } from '@/entities/Coin';
import type { Heart } from '@/entities/Heart';
import { PEARL, type Pearl } from '@/entities/Pearl';
import type { Enemy } from '@/entities/Enemy';
import { Stand } from '@/entities/Stand';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import { ATTACK, type DeathCause, type Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { audio } from '@/systems/Audio';
import { save } from '@/systems/SaveManager';
import { ANIM, SFX } from '@/content/assets';
import { TuningPanel } from '@/ui/TuningPanel';
import { BANTER_LEVEL_ID } from '@/ai/banter';
import { BanterSystem } from '@/systems/BanterSystem';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  hearts: Phaser.Physics.Arcade.Group;
  projectiles: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
}

interface GameSceneData {
  levelId?: string;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;

  private finished = false;
  /** Last solid ground the hero stood on safely (tile column/row of the ground). */
  private safeTile = { col: 0, row: 0 };
  /** Set when the last safe ground was a wooden stand (overrides `safeTile`). */
  private safeStand?: { stand: Stand; x: number };
  private dying = false;
  private tuning?: TuningPanel;
  /** Level 4 crew banter (AI lines with a hand-written fallback). */
  private banter?: BanterSystem;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.platformPrev.clear();
    const restarting = gameState.currentLevelId === def.id;
    gameState.startLevel(def.id);
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * (def.tileSize ?? GAME.TILE_SIZE));

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      hearts: this.physics.add.group({ allowGravity: false }),
      projectiles: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
    };

    this.level = new LevelManager(this, def);
    this.level.build();

    const spawn = this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);
    this.safeTile = { col: Math.floor(def.playerStart.x), row: Math.floor(def.playerStart.y) + 1 };
    this.safeStand = undefined;

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();

    // Level 4: the traitor crew talks back. Purely decorative, so a failure
    // here only means no banter, never a broken level.
    this.banter = undefined;
    if (def.id === BANTER_LEVEL_ID) {
      try {
        this.banter = new BanterSystem(this, { restart: restarting });
      } catch (error) {
        console.warn('[banter] could not start:', error);
      }
    }

    this.events.once('shutdown', () => {
      this.banter?.destroy();
      this.banter = undefined;
      audio.releaseScene();
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    this.banter?.update();

    if (this.finished || this.dying) return;

    this.player.update(time, delta);
    this.checkDangerZones(time);
    this.carryRiders();
    this.recordSafeGround();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer('fall');
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.12, 0.12, 0, 40);
    cam.setDeadzone(220, 150);
    cam.setRoundPixels(true);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.projectiles, (_p, object) => {
      this.handlePearl(object as Pearl);
    });

    this.physics.add.overlap(this.player, this.groups.hearts, (_p, object) => {
      this.handleHeart(object as Heart);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, (_p, object) => {
      if (this.dying || this.finished) return;
      const hazard = object as Phaser.GameObjects.Rectangle | Phaser.Physics.Arcade.Image;
      const water = hazard.getData('water') === true;
      if (water) this.splash(this.player.x, hazard.y - hazard.height / 2);
      this.killPlayer(water ? 'water' : 'spike');
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    if (this.level.goal) {
      const goal = this.level.goal;
      this.physics.add.overlap(this.player, goal, () => {
        if (goal.locked) {
          // The chest is chained shut until its guard is beaten.
          if (goal.nudge(this.time.now)) this.popText(goal.x, goal.y - 90, 'Defeat the guard first!', '#ffd27a');
          return;
        }
        goal.open();
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) this.scene.restart({ levelId: this.levelDef.id });
    });
    audio.bindMuteKey(this);

    // Sword: left mouse button (or a tap), with J / X as keyboard fallbacks.
    this.input.mouse?.disableContextMenu();
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.button === 0) this.tryAttack();
    });
    this.input.keyboard?.on('keydown-J', () => this.tryAttack());
    this.input.keyboard?.on('keydown-X', () => this.tryAttack());

    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  private tryAttack(): void {
    if (this.finished || this.dying || !this.player.attack(this.time.now)) return;
    // Resolve the hit once the blade is out, not on the wind-up frame.
    this.time.delayedCall(ATTACK.hitDelayMs, () => this.resolveAttack());
  }

  private resolveAttack(): void {
    if (this.player.dead) return;
    const box = this.player.attackBox();
    this.parryPearls(box);
    for (const child of this.groups.enemies.getChildren()) {
      const enemy = child as Enemy;
      if (!enemy.alive || !enemy.body) continue;
      const b = enemy.body;
      if (!Phaser.Geom.Intersects.RectangleToRectangle(box, new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height))) continue;
      if (enemy.isInvulnerable(this.time.now)) continue; // already reeling from a hit
      const killed = enemy.hit('sword', this.time.now);
      this.spark(enemy.x, enemy.y);
      this.burst(enemy.x, enemy.y, 0xffe9a8, killed ? 8 : 4);
      if (killed) {
        gameState.addScore(enemy.points);
        this.popText(enemy.x, enemy.y - 30, `+${enemy.points}`, '#ffe9a8');
      }
      this.cameras.main.shake(80, killed ? 0.004 : 0.0025);
      // Hitstop: a 50 ms freeze sells the impact.
      this.physics.world.pause();
      this.time.delayedCall(50, () => this.physics.world.resume());
    }
  }

  /** The blade also swats pearls out of the air. */
  private parryPearls(box: Phaser.Geom.Rectangle): void {
    for (const child of this.groups.projectiles.getChildren()) {
      const pearl = child as Pearl;
      if (!pearl.alive || !Phaser.Geom.Rectangle.Contains(box, pearl.x, pearl.y)) continue;
      pearl.pop();
      gameState.addScore(PEARL.points);
      this.spark(pearl.x, pearl.y);
      this.popText(pearl.x, pearl.y - 20, `+${PEARL.points}`, '#f4eefc');
    }
  }

  private spark(x: number, y: number): void {
    if (!this.anims.exists(ANIM.spark)) return;
    const fx = this.add.sprite(x, y, 'spark-1').setScale(2).setDepth(DEPTH.effects);
    fx.play(ANIM.spark);
    fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
  }

  private handleCoin(coin: Coin): void {
    if (this.player.dead || !coin.collect()) return;
    gameState.addCoin(coin.points, coin.counts);
    audio.play(this, coin.sound, { volume: coin.kind === 'gem' ? 0.45 : 0.4, detune: Phaser.Math.Between(-80, 120) });
    this.burst(coin.x, coin.y, coin.burstTint, coin.kind === 'gem' ? 14 : 6);
    this.popText(coin.x, coin.y - 18, `+${coin.points}`, coin.kind === 'gem' ? '#ff9cc2' : '#ffe9a8');
  }

  private handleHeart(heart: Heart): void {
    if (this.player.dead || !heart.collect()) return;
    audio.play(this, SFX.gem, { volume: 0.4, rate: 1.25 });
    this.burst(heart.x, heart.y, 0xff5d73, 12);
    if (gameState.gainLife()) {
      this.popText(heart.x, heart.y - 22, '+1 LIFE', '#ff8ba5');
    } else {
      gameState.addScore(100);
      this.popText(heart.x, heart.y - 22, '+100', '#ff8ba5');
    }
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      const killed = enemy.hit('stomp', this.time.now);
      player.bounce();
      if (killed) gameState.addScore(enemy.points);
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.cameras.main.shake(70, 0.0035);
      return;
    }

    if (enemy.isHarmless(this.time.now)) return;
    if (enemy.onTouchHero(this.time.now)) return;
    this.hurtPlayer(enemy.x);
  }

  /** Spear thrusts and club swings reach past the enemy's body. */
  private checkDangerZones(time: number): void {
    if (this.player.dead || this.player.isInvulnerable(time)) return;
    const b = this.player.body;
    const hero = new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
    for (const child of this.groups.enemies.getChildren()) {
      const enemy = child as Enemy;
      if (!enemy.alive) continue;
      const zone = enemy.dangerZone(time);
      if (zone && Phaser.Geom.Intersects.RectangleToRectangle(zone, hero)) {
        this.hurtPlayer(enemy.x);
        return;
      }
    }
  }

  private handlePearl(pearl: Pearl): void {
    if (!pearl.alive || this.dying || this.finished) return;
    if (this.player.isInvulnerable(this.time.now)) return;
    pearl.pop();
    this.hurtPlayer(pearl.x);
  }

  /** A hit that costs a heart but keeps the hero where they are (knockback). */
  hurtPlayer(fromX: number): void {
    const player = this.player;
    if (!player.hurt(fromX, this.time.now)) return;
    this.burst(player.x, player.y, 0xff6b6b, 5);
    this.cameras.main.shake(110, 0.006);
    if (!gameState.loseLife()) this.killPlayer('enemy', false);
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- state */

  /**
   * Remember the ground tile under the hero whenever both feet are on solid
   * land with nothing dangerous on top of it. Barrels, moving platforms and
   * ledge tips never count, so a respawn always lands on firm ground.
   */
  /** The wooden stand whose plank surface is at (px, py), if any. */
  standAt(px: number, py: number): Stand | undefined {
    for (const child of this.groups.platforms.getChildren()) {
      if (child instanceof Stand && child.supports(px, py)) return child;
    }
    return undefined;
  }

  /** Is there something to walk on at (px, py)? Ground tiles or a stand's plank. */
  isGroundAt(px: number, py: number): boolean {
    return this.level.isSolidAt(px, py) || this.standAt(px, py - 4) !== undefined;
  }

  private recordSafeGround(): void {
    if (this.dying || this.player.dead) return;
    const body = this.player.body;
    if (!body.blocked.down) return;
    const footY = body.bottom + 4;
    const lvl = this.level;
    const stand = this.standAt(body.center.x, body.bottom);
    if (stand && stand.supports(body.left + 2, body.bottom) && stand.supports(body.right - 2, body.bottom)) {
      this.safeStand = { stand, x: body.center.x };
      return;
    }
    if (!lvl.isSolidAt(body.left + 2, footY) || !lvl.isSolidAt(body.right - 2, footY)) return;
    this.safeStand = undefined;

    const col = Math.floor(body.center.x / lvl.tileSize);
    const row = Math.floor(footY / lvl.tileSize);
    const above = lvl.kindAtPx(body.center.x, footY - lvl.tileSize);
    if (above === 'spike') return;
    this.safeTile = { col, row };
  }

  /**
   * Where to come back after a death: the safe ground tile, stepped one tile
   * back toward the level start if that tile also has firm, spike-free ground.
   */
  private respawnPoint(): { x: number; y: number } {
    const lvl = this.level;
    if (this.safeStand?.stand.active) {
      // One block back toward the start, but never off the plank.
      const { stand, x } = this.safeStand;
      const b = stand.body;
      const backX = Phaser.Math.Clamp(x - lvl.tileSize, b.left + 18, b.right - 18);
      return { x: backX, y: b.top - lvl.tileSize / 2 };
    }
    const { col, row } = this.safeTile;
    const firm = (c: number) => {
      const x = c * lvl.tileSize + lvl.tileSize / 2;
      const y = row * lvl.tileSize + 1;
      return lvl.isSolidAt(x, y) && lvl.kindAtPx(x, y - lvl.tileSize) !== 'spike';
    };
    const back = firm(col - 1) ? col - 1 : col;
    // Stand in the empty tile above the ground (the player sprite is centred).
    return lvl.tileToWorld(back, row - 1);
  }

  /**
   * Lose a life and respawn at the start of the level, in place: the world is
   * not rebuilt, so pickups already taken stay taken. With no lives left the
   * run ends. `costsLife = false` when the life was already deducted (a hit
   * that took the last heart).
   */
  private killPlayer(cause: DeathCause, costsLife = true): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill(cause);
    const alive = costsLife ? gameState.loseLife() : gameState.lives > 0;
    this.cameras.main.shake(cause === 'water' ? 90 : 160, cause === 'water' ? 0.004 : 0.009);

    this.time.delayedCall(cause === 'water' ? 900 : 1000, () => {
      if (!alive) {
        this.gameOver();
        return;
      }
      const spawn = this.respawnPoint();
      this.cameras.main.flash(160, 255, 244, 220);
      this.player.respawn(spawn.x, spawn.y, this.time.now);
      this.dying = false;
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    audio.setRunning(this, false);
    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    const goal = this.level.goal;
    if (goal?.variant !== 'map') {
      // The treasure: the adventure is over.
      audio.play(this, SFX.gem, { volume: 0.6 });
      this.time.delayedCall(900, () => this.finishRun('complete'));
      return;
    }

    // A map fragment: show it off, then fade into the map screen.
    audio.play(this, SFX.gem, { volume: 0.55 });
    this.time.delayedCall(1500, () => {
      this.cameras.main.fadeOut(450, 20, 12, 6);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.stop(SCENES.HUD);
        this.scene.start(SCENES.MAP, { levelId: this.levelDef.id, nextId: next?.id });
      });
    });
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  /** Floating "+10" style feedback that drifts up and fades. */
  popText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color,
        stroke: '#3a2416',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects);
    this.tweens.add({
      targets: label,
      y: y - 46,
      alpha: 0,
      duration: 750,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  /** Droplets thrown up where the hero hits the sea. */
  splash(x: number, surfaceY: number): void {
    const emitter = this.add.particles(x, surfaceY - 6, TEX.particle, {
      speed: { min: 140, max: 360 },
      angle: { min: 235, max: 305 },
      lifespan: 650,
      gravityY: 900,
      scale: { start: 1.1, end: 0.2 },
      alpha: { start: 1, end: 0 },
      tint: [0xe8f7ff, 0xa9d8ee, 0x7fc3e4],
      emitting: false,
    });
    emitter.setDepth(DEPTH.water + 1);
    emitter.explode(22);
    this.time.delayedCall(900, () => emitter.destroy());
  }

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
