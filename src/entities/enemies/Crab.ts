import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { ANIM, type CrabState } from '@/content/assets';
import { Enemy, type HitSource } from '@/entities/Enemy';
import type { Stand } from '@/entities/Stand';
import type { GameScene } from '@/scenes/GameScene';

/** Crab numbers. */
export const CRAB = {
  scale: 1.75,
  hp: 2,
  points: 300,
  /** Slow, deliberate chase, px/s. */
  chaseSpeed: 72,
  /** How far it can see along its plank, in tiles. */
  sightTiles: 6,
  /** Vertical slack for "same level as me", px. */
  sightHeight: 70,
  /** Gives up after not seeing the hero for this long, ms. */
  forgetMs: 1800,
  /** Looks the other way every so often while waiting, ms. */
  lookAroundMs: 2600,
  /** Pinch when the hero is this close, px (centre to centre). */
  attackRange: 70,
  attackCooldownMs: 1300,
  /** Speeds up and slows down at this rate instead of snapping, px/s². */
  accel: 420,
  /** Minimum time between turns while chasing, ms. */
  turnLockMs: 260,
  /** After a hit: reels back and can't hurt or be hurt for this long, ms. */
  stunMs: 550,
};

type Mode = 'wait' | 'notice' | 'chase' | 'windup' | 'attack' | 'hurt';

/**
 * Crabby: waits on its plank, and once it sees the hero (or the hero lands on
 * the same plank) it scuttles toward them, slowly, never walking off the edge.
 * Up close it winds up and pinches.
 *
 * Takes two hits (sword or stomp, in any mix). The first knocks it back with
 * its Hit animation; the second knocks it out (Dead Hit, then Dead Ground).
 * It never leaves its plank, so it can't fall into the water.
 *
 * Animations: Idle (waiting), Jump (startled hop when it spots you), Fall,
 * Ground (landing), Run (chase), Anticipation + Attack + Attack Effect
 * (pinch), Hit (first hit), Dead Hit + Dead Ground (knocked out).
 */
export class Crab extends Enemy {
  private hp = CRAB.hp;
  private mode: Mode = 'wait';
  private dir: -1 | 1 = -1;
  private lastSeenAt = -Infinity;
  private nextLookAt: number;
  private nextAttackAt = 0;
  private stunUntil = 0;
  private wasOnGround = true;
  /** The plank it lives on. It never leaves it (no falling into the water). */
  private home?: Stand;
  /** Run/idle hysteresis, so it doesn't flicker between the two. */
  private moving = false;
  private turnLockUntil = 0;
  private airFrames = 0;

  constructor(scene: GameScene, x: number, y: number, facing: -1 | 1 = -1) {
    super(scene, x, y, 'crab-idle-0');
    this.points = CRAB.points;
    this.speed = CRAB.chaseSpeed;
    this.dir = facing;
    this.nextLookAt = scene.time.now + CRAB.lookAroundMs * (0.5 + Math.random());

    // Join the group first: Arcade groups reset body defaults on add.
    scene.groups.enemies.add(this);
    this.setScale(CRAB.scale);
    // 72×32 art; the shell and legs span x 17..57, y 6..29.
    this.body.setSize(36, 22);
    this.body.setOffset(18, 7);
    // Feet on the floor of the tile.
    this.y = y + GAME.TILE_SIZE / 2 - (7 + 22 - 16) * CRAB.scale;
    this.setFlipX(this.dir > 0);
    this.playAnim('idle');
  }

  /* ------------------------------------------------------------ combat */

  override isHarmless(time: number): boolean {
    return time < this.stunUntil;
  }

  override isInvulnerable(time: number): boolean {
    return time < this.stunUntil;
  }

  override hit(_source: HitSource, time: number): boolean {
    if (!this.alive || time < this.stunUntil) return false;
    this.hp -= 1;
    if (this.hp <= 0) {
      this.kill();
      return true;
    }
    // First hit: reel back with the Hit animation, briefly harmless.
    this.mode = 'hurt';
    this.stunUntil = time + CRAB.stunMs;
    const hero = (this.scene as GameScene).player;
    const away = hero && hero.body.center.x > this.x ? -1 : 1;
    // Knocked back, but kept on its plank (see keepOnHome).
    this.body.setVelocity(away * 150, -240);
    this.moving = false;
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(80, () => this.active && this.clearTint());
    this.playAnim('hit', true);
    // It's angry now: keep chasing after it recovers.
    this.lastSeenAt = time;
    return false;
  }

  /**
   * Knocked out: a Dead Hit hop straight up (it stays on its plank), then
   * Dead Ground where it lands, then it fades away.
   */
  override kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.clearTint();
    this.scene.tweens.killTweensOf(this);
    this.setScale(CRAB.scale);
    // Still lands on its plank, but nothing else bumps into it.
    const b = this.body;
    b.checkCollision.up = b.checkCollision.left = b.checkCollision.right = false;
    b.setVelocity(0, -240);
    this.play(ANIM.crab('deadHit'));

    const scene = this.scene as GameScene;
    const watch = scene.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        if (!this.active) {
          watch.remove();
          return;
        }
        this.keepOnHome();
        if (this.y > scene.physics.world.bounds.bottom + 100) {
          watch.remove();
          this.destroy();
          return;
        }
        if (b.velocity.y >= 0 && (b.blocked.down || b.touching.down)) {
          watch.remove();
          b.setVelocityX(0);
          this.play(ANIM.crab('deadGround'));
          scene.tweens.add({
            targets: this,
            alpha: 0,
            delay: 900,
            duration: 500,
            onComplete: () => this.destroy(),
          });
        }
      },
    });
  }

  /** Clamp it inside its plank, so knockback or a lunge never carries it off. */
  private keepOnHome(): void {
    const home = this.home;
    if (!home?.active) return;
    const half = this.body.halfWidth;
    const min = home.body.left + half;
    const max = home.body.right - half;
    if (this.x < min || this.x > max) {
      this.x = Phaser.Math.Clamp(this.x, min, max);
      this.body.setVelocityX(0);
      this.body.updateFromGameObject();
    }
  }

  /** Ease horizontal speed toward `target` instead of snapping to it. */
  private easeVelocityX(target: number, delta: number): void {
    const step = CRAB.accel * (delta / 1000);
    const vx = this.body.velocity.x;
    this.body.setVelocityX(vx < target ? Math.min(vx + step, target) : Math.max(vx - step, target));
  }

  /** Pick idle or run from the actual speed, with the run speeding up as it walks faster. */
  private animateBySpeed(): void {
    const speed = Math.abs(this.body.velocity.x);
    if (speed > 18) {
      this.playAnim('run');
      this.anims.timeScale = Phaser.Math.Clamp(speed / CRAB.chaseSpeed, 0.6, 1.15);
    } else {
      this.playAnim('idle');
      this.anims.timeScale = 1;
    }
  }

  /* ------------------------------------------------------------- brain */

  protected tick(time: number, delta: number): void {
    const scene = this.scene as GameScene;
    const hero = scene.player;
    const onGround = this.body.blocked.down || this.body.touching.down;
    // Safety net: should never happen now that it is kept on its plank.
    if (this.y > scene.physics.world.bounds.bottom + 100) {
      this.destroy();
      return;
    }

    const under = onGround ? scene.standAt(this.x, this.body.bottom) : undefined;
    if (under) this.home = under;
    this.keepOnHome();

    // Landing: the Ground anim plus a soft squash. Only after a real moment in
    // the air, so contact flicker on the plank doesn't retrigger it.
    if (!onGround) this.airFrames++;
    if (onGround && !this.wasOnGround && this.airFrames >= 4) {
      if (this.mode !== 'hurt') this.playAnim('ground', true);
      this.squash(1.12, 0.86);
    }
    this.wasOnGround = onGround;
    if (onGround) this.airFrames = 0;

    if (this.mode === 'hurt') {
      if (onGround) this.easeVelocityX(0, delta);
      if (time >= this.stunUntil && onGround) {
        // Recovered, and angry: straight back to chasing.
        this.mode = 'chase';
        this.lastSeenAt = time;
      }
      return;
    }

    if (!onGround) {
      // Airborne without a reason (knocked off, fell): show Fall.
      // (Ignore one-frame contact flicker, and don't cut a pinch short.)
      const busy = this.mode === 'notice' || this.mode === 'attack' || this.mode === 'windup';
      if (!busy && this.airFrames >= 4) this.playAnim('fall');
      return;
    }

    const sees = hero && !hero.dead && this.canSee(scene);
    if (sees) this.lastSeenAt = time;
    const interested = time - this.lastSeenAt < CRAB.forgetMs;

    switch (this.mode) {
      case 'wait': {
        this.easeVelocityX(0, delta);
        if (sees) {
          this.faceHero(scene, time, true);
          this.notice();
          return;
        }
        if (time >= this.nextLookAt) {
          this.turn(this.dir === 1 ? -1 : 1, time);
          this.nextLookAt = time + CRAB.lookAroundMs;
        }
        this.animateBySpeed();
        return;
      }
      case 'notice':
        // Waiting for the startled hop to land (handled by the Ground anim).
        if (onGround && this.body.velocity.y >= 0 && !this.isPlaying('jump')) this.mode = 'chase';
        return;
      case 'windup':
        this.easeVelocityX(0, delta * 2);
        return;
      case 'attack':
        if (!this.canStep(scene)) this.body.setVelocityX(0);
        else this.easeVelocityX(0, delta * 0.6);
        return;
      case 'chase': {
        if (!interested || !hero || hero.dead) {
          this.mode = 'wait';
          this.moving = false;
          this.animateBySpeed();
          return;
        }
        this.faceHero(scene, time);
        const dx = hero.body.center.x - this.x;
        const dy = hero.body.center.y - this.body.center.y;
        if (Math.abs(dx) < CRAB.attackRange && Math.abs(dy) < 50 && time >= this.nextAttackAt) {
          this.windup(time);
          return;
        }
        // Start walking when the hero is clearly away, stop when close: no flicker.
        if (this.moving && Math.abs(dx) < 22) this.moving = false;
        else if (!this.moving && Math.abs(dx) > 44) this.moving = true;
        // Stop at the plank's edge instead of walking off.
        const go = this.moving && this.canStep(scene);
        this.easeVelocityX(go ? this.dir * this.speed : 0, delta);
        if (!this.canStep(scene) && Math.sign(this.body.velocity.x) === this.dir) this.body.setVelocityX(0);
        this.animateBySpeed();
        return;
      }
    }
  }

  /** In front of it within sight range at about the same height, or on the same plank. */
  private canSee(scene: GameScene): boolean {
    const hero = scene.player;
    const h = hero.body;
    const dx = h.center.x - this.x;
    const dy = h.bottom - this.body.bottom;
    // Same plank: the hero is standing on the stand this crab stands on.
    const myStand = scene.standAt(this.x, this.body.bottom);
    if (myStand && (h.blocked.down || h.touching.down) && myStand.supports(h.center.x, h.bottom)) return true;
    if (Math.abs(dy) > CRAB.sightHeight) return false;
    if (Math.abs(dx) > CRAB.sightTiles * GAME.TILE_SIZE) return false;
    // Very close: it notices you behind it too.
    if (Math.abs(dx) < GAME.TILE_SIZE * 1.5) return true;
    return Math.sign(dx) === this.dir;
  }

  /** Is there plank (or ground) just ahead of its feet? */
  private canStep(scene: GameScene): boolean {
    const aheadX = this.x + this.dir * (this.body.halfWidth + 6);
    return scene.isGroundAt(aheadX, this.body.bottom + 4);
  }

  /** Turn toward the hero, with a dead zone and a short lock so it doesn't jitter. */
  private faceHero(scene: GameScene, time: number, force = false): void {
    const dx = scene.player.body.center.x - this.x;
    if (Math.abs(dx) < 16) return;
    const want = dx > 0 ? 1 : -1;
    if (want === this.dir) return;
    if (!force && time < this.turnLockUntil) return;
    this.turn(want, time);
  }

  /** Flip direction with a quick squeeze, so the turn reads as a motion. */
  private turn(dir: -1 | 1, time: number): void {
    this.dir = dir;
    this.turnLockUntil = time + CRAB.turnLockMs;
    this.setFlipX(dir > 0);
    this.squash(0.8, 1.08);
  }

  /** Brief squash-and-stretch that eases back to normal. */
  private squash(sx: number, sy: number): void {
    if (!this.alive) return;
    this.scene.tweens.killTweensOf(this);
    this.setScale(CRAB.scale * sx, CRAB.scale * sy);
    this.scene.tweens.add({
      targets: this,
      scaleX: CRAB.scale,
      scaleY: CRAB.scale,
      duration: 180,
      ease: 'Quad.easeOut',
    });
  }

  /** Startled hop when it first spots the hero. */
  private notice(): void {
    this.mode = 'notice';
    this.moving = false;
    this.body.setVelocity(0, -230);
    this.squash(0.9, 1.12);
    this.playAnim('jump', true);
    this.popMark();
  }

  private windup(time: number): void {
    this.mode = 'windup';
    this.nextAttackAt = time + CRAB.attackCooldownMs;
    this.body.setVelocityX(0);
    this.playAnim('anticipation', true);
    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (!this.alive || this.mode !== 'windup') return;
      this.mode = 'attack';
      const scene = this.scene as GameScene;
      this.faceHero(scene, scene.time.now, true);
      const dx = scene.player.body.center.x - this.x;
      // Lunge at the hero (not past them when they're right on top of it).
      if (Math.abs(dx) >= 16 && this.canStep(scene)) this.body.setVelocityX(this.dir * 200);
      this.squash(1.12, 0.92);
      this.playAnim('attack', true);
      this.attackEffect();
      this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        if (!this.alive || this.mode !== 'attack') return;
        this.body.setVelocityX(0);
        this.mode = 'chase';
      });
    });
  }

  /** The claw-snap swoosh in front of it. */
  private attackEffect(): void {
    const key = 'crab-fx';
    if (!this.scene.anims.exists(key) || !this.scene.textures.exists('crab-fx-0')) return;
    const fx = this.scene.add
      .sprite(this.x + this.dir * 40 * CRAB.scale * 0.6, this.body.center.y, 'crab-fx-0')
      .setScale(CRAB.scale * 0.8)
      .setFlipX(this.dir < 0)
      .setDepth(DEPTH.effects);
    fx.play(key);
    fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
  }

  /** A little "!" over its head. */
  private popMark(): void {
    const mark = this.scene.add
      .text(this.x, this.body.top - 18, '!', {
        fontFamily: 'monospace',
        fontSize: '26px',
        color: '#ffe27a',
        stroke: '#3a1a10',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: mark,
      y: mark.y - 16,
      alpha: 0,
      delay: 350,
      duration: 400,
      onComplete: () => mark.destroy(),
    });
  }

  /* ------------------------------------------------------------ visuals */

  private isPlaying(state: CrabState): boolean {
    return this.anims.isPlaying && this.anims.currentAnim?.key === ANIM.crab(state);
  }

  private playAnim(state: CrabState, restart = false): void {
    const key = ANIM.crab(state);
    if (!this.scene.anims.exists(key)) return;
    // Let one-shot reactions (land, hit, jump) finish before looping anims take over.
    const current = this.anims.currentAnim?.key;
    const oneShots = [ANIM.crab('ground'), ANIM.crab('hit'), ANIM.crab('jump')];
    if (!restart && this.anims.isPlaying && current && oneShots.includes(current) && current !== key) return;
    if (!restart && current === key) return;
    if (key !== ANIM.crab('run')) this.anims.timeScale = 1;
    this.play(key);
  }
}
