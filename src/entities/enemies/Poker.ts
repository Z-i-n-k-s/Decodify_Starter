import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { ANIM } from '@/content/assets';
import { Puppet } from '@/entities/enemies/Puppet';
import type { GameScene } from '@/scenes/GameScene';

/** Poker numbers. */
export const POKER = {
  scale: 1.25,
  points: 200,
  patrolSpeed: 40,
  /** "Slow running" toward the hero once spotted, px/s. */
  chaseSpeed: 66,
  /** Wanders this far from where it was placed, in tiles. */
  patrolTiles: 3,
  sightTiles: 5,
  /** Thrusts when the hero is this close in front, px (body edge to body edge). */
  thrustRange: 64,
  windupMs: 420,
  thrustMs: 260,
  recoverMs: 450,
  cooldownMs: 1400,
  /** How far the spear reaches past its body during a thrust, px. */
  reach: 58,
};

type Mode = 'patrol' | 'chase' | 'windup' | 'thrust' | 'recover';

/**
 * A spear pirate. Patrols slowly; when it sees the hero in front it jogs at
 * them, plants its feet (wind-up), and thrusts the spear, which reaches past
 * its body (`dangerZone`). One hit (sword or stomp) knocks it out.
 *
 * The art has only two walk drawings and one attack pose per side, so code
 * carries the motion: a step bob, a lean into the run, a pull-back crouch
 * with a white blink before the thrust, and a forward stretch on it.
 */
export class Poker extends Puppet {
  private mode: Mode = 'patrol';
  private modeUntil = 0;
  private nextThrustAt = 0;
  private readonly homeX: number;
  private walkPhase = Math.random() * Math.PI * 2;

  constructor(scene: GameScene, x: number, y: number, facing: -1 | 1 = -1) {
    super(scene, x, y, {
      texture: 'poker-walk-left-0',
      bodyWidth: 32,
      bodyHeight: 52,
      scale: POKER.scale,
      // The torso sits ~10 art px behind the frame centre (the spear is in front).
      artShiftX: 10 * POKER.scale,
    });
    this.dir = facing;
    this.homeX = x;
    this.points = POKER.points;
    this.speed = POKER.patrolSpeed;
    this.playWalk();
  }

  override dangerZone(): Phaser.Geom.Rectangle | null {
    if (this.mode !== 'thrust') return null;
    const b = this.body;
    const x = this.dir > 0 ? b.right : b.left - POKER.reach;
    return new Phaser.Geom.Rectangle(x, b.center.y - 12, POKER.reach, 22);
  }

  protected tick(time: number, delta: number): void {
    const scene = this.scene as GameScene;
    const hero = scene.player;
    const onGround = this.body.blocked.down || this.body.touching.down;
    if (this.y > scene.physics.world.bounds.bottom + 100) {
      this.destroy();
      return;
    }

    const dx = hero ? hero.body.center.x - this.body.center.x : 0;
    const dy = hero ? hero.body.bottom - this.body.bottom : 0;
    const inFront = Math.sign(dx) === this.dir;
    const sees =
      !!hero &&
      !hero.dead &&
      Math.abs(dy) < 70 &&
      Math.abs(dx) < POKER.sightTiles * GAME.TILE_SIZE &&
      (inFront || Math.abs(dx) < 70);

    switch (this.mode) {
      case 'patrol':
      case 'chase': {
        if (sees) {
          this.mode = 'chase';
          if (!inFront && Math.abs(dx) > 8) this.turn();
        } else if (this.mode === 'chase') {
          this.mode = 'patrol';
        }
        const gap = Math.abs(dx) - this.body.halfWidth - (hero?.body.halfWidth ?? 0);
        if (this.mode === 'chase' && gap < POKER.thrustRange && time >= this.nextThrustAt && onGround) {
          this.startWindup(time);
          break;
        }
        if (this.mode === 'patrol' && Math.abs(this.body.center.x + this.dir * 4 - this.homeX) > POKER.patrolTiles * GAME.TILE_SIZE) {
          this.turn();
        }
        const blocked = this.dir > 0 ? this.body.blocked.right : this.body.blocked.left;
        let target = this.dir * (this.mode === 'chase' ? POKER.chaseSpeed : POKER.patrolSpeed);
        if (blocked || (onGround && !this.groundAhead())) {
          if (this.mode === 'patrol') this.turn();
          target = 0;
          this.body.setVelocityX(0);
        }
        // Ease into the speed: no instant starts or stops.
        const vx = this.body.velocity.x;
        const step = 360 * (delta / 1000);
        this.body.setVelocityX(vx + Phaser.Math.Clamp(target - vx, -step, step));
        this.animateWalk(delta);
        break;
      }
      case 'windup':
        this.body.setVelocityX(0);
        if (time >= this.modeUntil) this.startThrust(time);
        break;
      case 'thrust':
        // The lunge decays, and never carries it off a ledge.
        this.body.setVelocityX(this.groundAhead() ? this.body.velocity.x * 0.88 : 0);
        if (time >= this.modeUntil) {
          this.mode = 'recover';
          this.modeUntil = time + POKER.recoverMs;
          this.visual.setTexture(`poker-walk-${this.facing}-0`);
          this.easeLook(1, 1, 180);
        }
        break;
      case 'recover':
        this.body.setVelocityX(0);
        this.visual.setAngle(this.visual.angle * 0.85);
        if (time >= this.modeUntil) {
          this.mode = 'chase';
          this.playWalk();
        }
        break;
    }
  }

  private startWindup(time: number): void {
    this.mode = 'windup';
    this.modeUntil = time + POKER.windupMs;
    this.nextThrustAt = time + POKER.cooldownMs;
    this.body.setVelocityX(0);
    this.visual.anims.stop();
    this.visual.setTexture(`poker-walk-${this.facing}-1`);
    // Pull back: lean away and crouch. A white blink is the tell.
    this.scene.tweens.add({ targets: this.visual, angle: -this.dir * 8, duration: POKER.windupMs * 0.7, ease: 'Quad.easeOut' });
    this.easeLook(0.94, 0.9, POKER.windupMs * 0.8);
    this.flash(80);
  }

  private startThrust(time: number): void {
    this.mode = 'thrust';
    this.modeUntil = time + POKER.thrustMs;
    this.visual.setTexture(`poker-attack-${this.facing}-0`);
    this.scene.tweens.killTweensOf(this.visual);
    this.visual.setAngle(this.dir * 5);
    // Stretch forward on the jab, then settle.
    this.setLook(1.12, 0.95);
    this.easeLook(1, 1, POKER.thrustMs + 60);
    this.scene.tweens.add({ targets: this.visual, angle: 0, duration: POKER.thrustMs + 160 });
    if (this.groundAhead()) this.body.setVelocityX(this.dir * 170);
  }

  private turn(): void {
    this.dir = this.dir > 0 ? -1 : 1;
    this.body.setVelocityX(0);
    // A quick squeeze sells the about-face.
    this.setLook(0.85, 1.04);
    this.easeLook(1, 1, 160);
    this.playWalk(true);
  }

  private playWalk(restart = false): void {
    this.playOn(ANIM.pokerWalk(this.facing), restart);
  }

  /** Two-frame walk plus a step bob and a lean, all scaled by actual speed. */
  private animateWalk(delta: number): void {
    const speed = Math.abs(this.body.velocity.x);
    if (speed < 8) {
      // Standing: frame 0 and a slow breathing bob.
      this.visual.anims.stop();
      this.visual.setTexture(`poker-walk-${this.facing}-0`);
      this.walkPhase += delta * 0.004;
      this.setLook(1, 1 + Math.sin(this.walkPhase) * 0.02);
      this.visual.setAngle(this.visual.angle * 0.8);
      return;
    }
    this.playWalk();
    this.visual.anims.timeScale = Phaser.Math.Clamp(speed / POKER.patrolSpeed, 0.8, 1.8);
    this.walkPhase += delta * 0.012 * (speed / POKER.patrolSpeed);
    const bob = Math.abs(Math.sin(this.walkPhase));
    this.setLook(1 + bob * 0.03, 1 - bob * 0.05);
    const lean = this.dir * (speed > POKER.patrolSpeed + 5 ? 5 : 2);
    this.visual.setAngle(this.visual.angle + (lean - this.visual.angle) * 0.2);
  }
}
