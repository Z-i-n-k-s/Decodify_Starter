import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { ART } from '@/content/assets';
import type { GameScene } from '@/scenes/GameScene';

/** Pearl numbers. */
export const PEARL = {
  /** Launch speed, px/s. */
  speed: 330,
  /** Gravity once it has flown past the aim point, px/s². */
  dropGravity: 900,
  /** Safety: seconds before it pops on its own. */
  lifetime: 6,
  radius: 9,
  points: 25,
};

/**
 * Straight-line launch velocity from (fromX, fromY) toward (toX, toY).
 * Pure function so it can be unit-tested without Phaser.
 */
export function aimVelocity(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  speed: number,
): { vx: number; vy: number; distance: number } {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const distance = Math.hypot(dx, dy);
  if (distance < 1e-6) return { vx: speed, vy: 0, distance: 0 };
  return { vx: (dx / distance) * speed, vy: (dy / distance) * speed, distance };
}

/**
 * A pearl spat by a shell. It flies in a straight line toward where the hero
 * was when it was fired (no homing). Once it passes that spot it drops, and
 * it pops when it hits the hero, the ground, a wall, the sea, a sword, or
 * leaves the world.
 */
export class Pearl extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  alive = true;
  private age = 0;
  private travelled = 0;
  private readonly aimDistance: number;

  constructor(scene: GameScene, x: number, y: number, targetX: number, targetY: number) {
    super(scene, x, y, ART.pearl);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    scene.groups.projectiles.add(this);

    this.setDepth(DEPTH.enemies + 1).setScale(0.9);
    this.body.setAllowGravity(false);
    this.body.setCircle(PEARL.radius, 16 - PEARL.radius, 16 - PEARL.radius);
    const aim = aimVelocity(x, y, targetX, targetY, PEARL.speed);
    this.aimDistance = aim.distance;
    this.body.setVelocity(aim.vx, aim.vy);

    // Pop in.
    this.setScale(0.2);
    scene.tweens.add({ targets: this, scale: 0.9, duration: 120, ease: 'Back.easeOut' });
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.alive) return;
    const dt = delta / 1000;
    this.age += dt;
    this.rotation += dt * 8;

    // Past the aim point: it loses its push and falls.
    if (!this.body.allowGravity) {
      this.travelled += PEARL.speed * dt;
      if (this.travelled >= this.aimDistance) {
        this.body.setAllowGravity(true);
        this.body.setGravityY(PEARL.dropGravity - this.scene.physics.world.gravity.y);
      }
    }

    const scene = this.scene as GameScene;
    const level = scene.level;
    const kind = level?.kindAtPx(this.x, this.y);
    const landed = level?.isSolidAt(this.x, this.y) || kind === 'water' || kind === 'spike';
    if (landed || this.age > PEARL.lifetime || this.y > (level?.heightPx ?? 9999) + 64) this.pop();
  }

  /** Burst and remove. Safe to call twice. */
  pop(): void {
    if (!this.alive) return;
    this.alive = false;
    this.body.enable = false;
    const scene = this.scene;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bit = scene.add.circle(this.x, this.y, 3, 0xf4eefc).setDepth(DEPTH.effects);
      scene.tweens.add({
        targets: bit,
        x: this.x + Math.cos(a) * 26,
        y: this.y + Math.sin(a) * 26,
        alpha: 0,
        duration: 260,
        onComplete: () => bit.destroy(),
      });
    }
    scene.tweens.add({ targets: this, scale: 0, alpha: 0, duration: 120, onComplete: () => this.destroy() });
  }
}
