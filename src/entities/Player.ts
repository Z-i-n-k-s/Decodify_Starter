import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { ANIM, SFX, type Facing, type HeroState } from '@/content/assets';
import { TEX } from '@/core/textures';
import { audio } from '@/systems/Audio';
import { input } from '@/systems/InputManager';
import { approach, clamp } from '@/utils/math';
import type { PlayerSpec } from '@/content/player';

/** How the player died. Changes the death animation and sound. */
export type DeathCause = 'water' | 'spike' | 'enemy' | 'fall';

/** Sword numbers. Reach is measured from the hitbox edge (the art's blade ~56 px). */
export const ATTACK = {
  /** 3 frames at 9 fps: wind-up, swing, follow-through. */
  durationMs: 340,
  cooldownMs: 440,
  /** When the blade is out: the start of the swing frame (1000 / 9 ms). */
  hitDelayMs: 115,
  reach: 60,
  lunge: 90,
};

/**
 * The pirate hero.
 *
 * Two objects work together:
 *  - `this` is an invisible Arcade sprite that owns the physics body. Its body
 *    never changes size, so collisions stay stable.
 *  - `this.visual` is the animated sprite you see. It is anchored at the feet
 *    and is free to squash, stretch, tilt, and blink without touching physics.
 *
 * Feel comes from: acceleration toward a target speed, a variable-height jump,
 * coyote time, a jump buffer, and landing squash scaled by impact speed. All
 * numbers live in src/config/physics.ts and are live-editable with `~`.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly spec: PlayerSpec;
  readonly visual: Phaser.GameObjects.Sprite;
  dead = false;

  private coyote = 0;
  private buffer = 0;
  private jumpCutDone = true;
  private invulnUntil = 0;
  private facing: Facing = 'right';
  private wasOnGround = false;
  /** Vertical speed on the previous frame; the landing impact. */
  private lastVy = 0;
  private squashX = 1;
  private squashY = 1;
  private tilt = 0;
  private dustTimer = 0;
  private heroState: HeroState = 'idle';
  private attackUntil = 0;
  /** Grabbed (by a Tooth): no walking or jumping until this time. Swinging still works. */
  private heldUntil = 0;
  /** The white slash arc in front of the hero during a swing. */
  private slash?: Phaser.GameObjects.Sprite;
  private attackReadyAt = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec.texture);
    this.spec = spec;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setVisible(false);

    const { width, height } = spec.body;
    this.body.setSize(width, height);
    // Centre the body horizontally on the sprite, feet on the frame bottom.
    this.body.setOffset((this.width - width) / 2, this.height - height);
    this.body.setCollideWorldBounds(false);

    this.visual = scene.add
      .sprite(x, y, spec.texture)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.player);
    this.visual.play(ANIM.hero('idle', 'right'));

    // Keep the visual glued to the body after physics has moved it.
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncVisual, this);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncVisual, this);
      this.visual.destroy();
      this.slash?.destroy();
    });
  }

  /** Facing direction: 1 = right, -1 = left. */
  get direction(): number {
    return this.facing === 'right' ? 1 : -1;
  }

  get onGround(): boolean {
    return this.body.blocked.down || this.body.touching.down;
  }

  isInvulnerable(time: number): boolean {
    return time < this.invulnUntil;
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;

    const dt = Math.min(delta, 40) / 1000;
    const onGround = this.onGround;

    this.body.setMaxVelocity(TUNING.maxRun * 2.2, TUNING.maxFall);

    // --- landing ----------------------------------------------------------
    if (onGround && !this.wasOnGround) this.land(this.lastVy);
    if (!onGround && this.wasOnGround && this.body.velocity.y >= 0) {
      // Walked off a ledge: a slight stretch reads as "falling now".
      this.squash(0.94, 1.06);
    }

    // --- coyote time + jump buffer ---------------------------------------
    this.coyote = onGround ? TUNING.coyoteMs : Math.max(0, this.coyote - delta);
    if (input.consumeJump()) this.buffer = TUNING.jumpBufferMs;
    else this.buffer = Math.max(0, this.buffer - delta);

    // --- held (grabbed) ------------------------------------------------------
    const held = time < this.heldUntil;
    if (held) this.buffer = 0;

    // --- horizontal movement ---------------------------------------------
    const attacking = this.isAttacking(time);
    const want = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    // Held: can't walk, but can still turn to face (and slash) the grabber.
    const dir = held ? 0 : want;
    // A grounded swing plants the feet: most of the run speed is lost.
    const target = dir * TUNING.maxRun * (attacking && onGround ? 0.3 : 1);
    const accel = onGround ? (dir !== 0 ? TUNING.runAccel : TUNING.runDecel) : TUNING.airAccel;
    this.body.setVelocityX(approach(this.body.velocity.x, target, accel * dt));
    // Facing is locked mid-swing so the hit lands where the sword points.
    if (want !== 0 && !attacking) this.facing = want > 0 ? 'right' : 'left';

    // --- jump --------------------------------------------------------------
    if (this.buffer > 0) {
      if (this.coyote > 0) {
        this.jump(TUNING.jumpVelocity);
      } else if (this.tryAirJump()) {
        this.buffer = 0;
        this.jumpCutDone = false;
      }
    }

    // Release early => shorter hop. Only cut once per jump.
    if (!input.jumpHeld && !this.jumpCutDone && this.body.velocity.y < 0) {
      this.body.setVelocityY(this.body.velocity.y * TUNING.jumpCut);
      this.jumpCutDone = true;
    }

    // --- animation + juice --------------------------------------------------
    const vx = Math.abs(this.body.velocity.x);
    const running = onGround && vx > 30;
    if (attacking) this.setHeroState('attack');
    else if (!onGround) this.setHeroState(this.body.velocity.y < 0 ? 'jump' : 'fall');
    else this.setHeroState(running ? 'run' : 'idle');

    // Run cycle speed follows actual speed, so acceleration is visible.
    if (this.heroState === 'run') this.visual.anims.timeScale = clamp(vx / TUNING.maxRun, 0.55, 1.25);
    else this.visual.anims.timeScale = 1;

    // Lean into motion while airborne; settle when grounded.
    const lean = onGround ? 0 : clamp(this.body.velocity.x / TUNING.maxRun, -1, 1) * 0.08;
    this.tilt = approach(this.tilt, lean, dt * 1.2);

    // Squash relaxes back to 1 each frame.
    this.squashX = approach(this.squashX, 1, dt * 3.2);
    this.squashY = approach(this.squashY, 1, dt * 3.2);

    if (running) {
      this.dustTimer -= delta;
      if (this.dustTimer <= 0) {
        this.dustTimer = 140;
        this.dust(1, 0.5);
      }
    }
    audio.setRunning(this.scene, running);

    this.visual.setAlpha(this.isInvulnerable(time) ? 0.4 + 0.35 * Math.sin(time / 45) : 1);

    this.wasOnGround = onGround;
    this.lastVy = this.body.velocity.y;
  }

  /* ------------------------------------------------------------ actions */

  /** Pin the hero in place until `until` (scene time). Pass 0 to release. */
  hold(until: number): void {
    this.heldUntil = until;
    if (until > 0) this.body.setVelocityX(0);
  }

  isHeld(time: number): boolean {
    return time < this.heldUntil;
  }

  isAttacking(time: number): boolean {
    return time < this.attackUntil;
  }

  /**
   * Start a sword swing. Returns false while dead or on cooldown. The scene
   * resolves hits with `attackBox()` once the blade is out.
   */
  attack(time: number): boolean {
    if (this.dead || time < this.attackReadyAt) return false;
    this.attackUntil = time + ATTACK.durationMs;
    this.attackReadyAt = time + ATTACK.cooldownMs;
    this.setHeroState('attack', true);
    this.playSlash();
    this.squash(1.12, 0.93);
    if (this.onGround) this.body.setVelocityX(this.body.velocity.x + this.direction * ATTACK.lunge);
    audio.whoosh(this.scene);
    return true;
  }

  /** The area the blade covers, in world pixels. */
  attackBox(): Phaser.Geom.Rectangle {
    const b = this.body;
    const x = this.facing === 'right' ? b.right - 6 : b.left + 6 - ATTACK.reach;
    return new Phaser.Geom.Rectangle(x, b.top - 6, ATTACK.reach, b.height + 10);
  }

  private jump(velocity: number): void {
    this.body.setVelocityY(-velocity);
    this.buffer = 0;
    this.coyote = 0;
    this.jumpCutDone = false;
    this.wasOnGround = false;
    this.squash(0.72, 1.3);
    this.dust(5, 1);
    audio.play(this.scene, SFX.jump, { volume: 0.35 });
  }

  private land(impact: number): void {
    // Map impact speed to squash: a hop barely squashes, a long fall thumps.
    const t = clamp((impact - 150) / (TUNING.maxFall - 150), 0, 1);
    if (t <= 0) return;
    this.squash(1 + 0.35 * t, 1 - 0.32 * t);
    this.dust(Math.round(3 + 7 * t), 0.6 + t);
    if (t > 0.75) this.scene.cameras.main.shake(70, 0.0025 * t);
  }

  /** A stomp bounce. */
  bounce(strength = TUNING.stompBounce): void {
    this.body.setVelocityY(-strength);
    this.jumpCutDone = true;
    this.squash(0.8, 1.22);
  }

  springBounce(): void {
    this.body.setVelocityY(-TUNING.springVelocity);
    this.jumpCutDone = false;
    this.squash(0.65, 1.4);
  }

  /**
   * Extension hook for extra air jumps. Override in a subclass, apply your own
   * upward velocity, and return true when you handled the press.
   */
  protected tryAirJump(): boolean {
    return false;
  }

  /** Take a hit. Returns false when still invulnerable (nothing happened). */
  hurt(fromX: number, time: number): boolean {
    if (this.dead || this.isInvulnerable(time)) return false;

    this.invulnUntil = time + TUNING.invulnMs;
    const away = this.x < fromX ? -1 : 1;
    this.body.setVelocity(away * TUNING.knockbackX, -TUNING.knockbackY);
    this.jumpCutDone = true;
    this.squash(1.25, 0.8);
    this.flashTint(0xff6b6b, 180);
    audio.play(this.scene, SFX.hurt, { volume: 0.55 });
    return true;
  }

  /** Death animation. The scene decides what happens next. */
  kill(cause: DeathCause): void {
    if (this.dead) return;
    this.dead = true;
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(false);
    this.body.enable = false;
    audio.setRunning(this.scene, false);
    audio.play(this.scene, SFX.death, { volume: 0.6 });
    this.visual.anims.timeScale = 1;
    this.visual.play(ANIM.hero('fall', this.facing), true);

    if (cause === 'water') {
      // Sink below the surface.
      this.scene.tweens.add({
        targets: this.visual,
        y: this.visual.y + 70,
        alpha: 0,
        duration: 700,
        ease: 'Quad.easeIn',
      });
      return;
    }

    // Classic pop-up-and-drop, spinning away from the hit.
    this.flashTint(0xff4d4d, 260);
    this.scene.tweens.add({
      targets: this.visual,
      y: this.visual.y - 90,
      angle: this.direction * -25,
      duration: 260,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.scene.tweens.add({
          targets: this.visual,
          y: this.visual.y + 420,
          angle: this.direction * -120,
          alpha: 0.2,
          duration: 700,
          ease: 'Quad.easeIn',
        });
      },
    });
  }

  /** Bring the hero back at a spawn point with a short grace period. */
  respawn(x: number, y: number, time: number): void {
    this.scene.tweens.killTweensOf(this.visual);
    this.dead = false;
    this.body.enable = true;
    this.body.setAllowGravity(true);
    this.body.reset(x, y);
    this.facing = 'right';
    this.wasOnGround = false;
    this.lastVy = 0;
    this.buffer = 0;
    this.coyote = 0;
    this.invulnUntil = time + TUNING.invulnMs;
    this.visual.setAngle(0).setAlpha(1).clearTint();
    this.squash(0.6, 1.4);
    this.setHeroState('fall', true);
    this.syncVisual();
  }

  /* ------------------------------------------------------------ visuals */

  private setHeroState(state: HeroState, force = false): void {
    const key = ANIM.hero(state, this.facing);
    if (!force && this.visual.anims.currentAnim?.key === key) return;
    this.heroState = state;
    this.visual.play(key, true);
  }

  private squash(sx: number, sy: number): void {
    this.squashX = sx;
    this.squashY = sy;
  }

  private flashTint(color: number, ms: number): void {
    this.visual.setTint(color);
    this.scene.time.delayedCall(ms, () => {
      if (this.visual.active) this.visual.clearTint();
    });
  }

  /** Sand puffs at the feet. */
  private dust(count: number, power: number): void {
    const emitter = this.scene.add.particles(this.body.center.x, this.body.bottom - 2, TEX.particle, {
      speed: { min: 30 * power, max: 110 * power },
      angle: { min: 200, max: 340 },
      lifespan: { min: 260, max: 460 },
      gravityY: -40,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.75, end: 0 },
      tint: 0xf3e3c3,
      emitting: false,
    });
    emitter.setDepth(DEPTH.player - 1);
    emitter.explode(count);
    this.scene.time.delayedCall(600, () => emitter.destroy());
  }

  private playSlash(): void {
    const key = ANIM.slash(this.facing);
    if (!this.scene.anims.exists(key)) return;
    if (!this.slash) {
      this.slash = this.scene.add.sprite(0, 0, `${key}-0`).setScale(2.2).setDepth(DEPTH.player + 1);
      this.slash.on(Phaser.Animations.Events.ANIMATION_COMPLETE, () => this.slash?.setVisible(false));
    }
    this.slash.setVisible(true).setAlpha(0.95);
    this.slash.play(key, true);
    this.syncVisual();
  }

  /** Place the visual on the body's feet. Runs after physics each frame. */
  private syncVisual(): void {
    if (!this.visual.active || (this.dead && this.body && !this.body.enable)) return;
    const shift = this.spec.artShiftX * (this.facing === 'right' ? 1 : -1);
    this.visual.setPosition(this.body.center.x + shift, this.body.bottom + this.spec.artShiftY);
    this.visual.setScale(this.spec.scale * this.squashX, this.spec.scale * this.squashY);
    this.visual.setRotation(this.tilt);
    if (this.slash?.visible) {
      const dir = this.facing === 'right' ? 1 : -1;
      this.slash.setPosition(this.body.center.x + dir * (this.body.width / 2 + 30), this.body.center.y - 2);
    }
  }
}
