import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { ART } from '@/content/assets';
import type { GameScene } from '@/scenes/GameScene';

/**
 * What waits at the end of a level:
 *  - `map`: a fragment of the treasure map (levels 1–3). Floats over its tile.
 *  - `treasure`: the chest (final level). Stands on the floor of its tile.
 */
export type GoalVariant = 'map' | 'treasure';

export function isGoalVariant(value: unknown): value is GoalVariant {
  return value === 'map' || value === 'treasure';
}

export class Goal extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly variant: GoalVariant;
  /** Which map piece (1-based) this is. */
  readonly fragment: number;
  opened = false;
  /** Locked chests ignore the hero until `unlock()` (after a boss falls). */
  locked = false;
  private nextNudgeAt = 0;
  private glow: Phaser.GameObjects.Ellipse;

  /** `fragment`: which map piece (1-based) this is (shown on the map screen). */
  constructor(scene: GameScene, x: number, y: number, variant: GoalVariant = 'map', fragment = 1) {
    super(scene, x, y, variant === 'map' ? ART.mapPiece : 'chest-0');
    this.variant = variant;
    this.fragment = fragment;
    this.setDepth(DEPTH.items);

    if (variant === 'map') {
      this.setDisplaySize(56, 56);
    } else {
      // 130×119 chest, standing on the floor of its tile.
      this.setOrigin(0.5, 1);
      this.y = y + GAME.TILE_SIZE / 2;
      this.setScale(0.62);
    }

    scene.add.existing(this);
    scene.physics.add.existing(this, true);

    const glowY = variant === 'map' ? this.y : this.y - 30;
    this.glow = scene.add
      .ellipse(this.x, glowY, variant === 'map' ? 110 : 120, 90, 0xfff1a8, 0.28)
      .setDepth(DEPTH.items - 1);
    scene.tweens.add({
      targets: this.glow,
      alpha: 0.06,
      scale: 1.25,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    if (variant === 'map') {
      // Bob and sway; the static body stays put, which is what we want.
      scene.tweens.add({
        targets: this,
        y: this.y - 10,
        angle: { from: -6, to: 6 },
        duration: 1100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  /** Chain it shut: dimmed, no glow. */
  lock(): void {
    this.locked = true;
    this.setTint(0x6f6688);
    this.glow.setVisible(false);
  }

  /** The guard is down: the chest lights up and hops. */
  unlock(): void {
    if (!this.locked) return;
    this.locked = false;
    this.clearTint();
    this.glow.setVisible(true);
    const baseY = this.y;
    this.scene.tweens.add({ targets: this, y: baseY - 26, duration: 220, yoyo: true, ease: 'Quad.easeOut' });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const star = this.scene.add.circle(this.x, this.y - 40, 4, 0xffe27a).setDepth(DEPTH.effects);
      this.scene.tweens.add({
        targets: star,
        x: this.x + Math.cos(a) * 90,
        y: this.y - 40 + Math.sin(a) * 70,
        alpha: 0,
        duration: 700,
        onComplete: () => star.destroy(),
      });
    }
  }

  /** Touched while locked: rattle. Returns true at most every 1.5 s (for a message). */
  nudge(time: number): boolean {
    if (time < this.nextNudgeAt) return false;
    this.nextNudgeAt = time + 1500;
    this.scene.tweens.add({ targets: this, angle: { from: -5, to: 5 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => this.setAngle(0) });
    return true;
  }

  /** Map: lift off toward the camera. Chest: swing open. */
  open(): void {
    if (this.opened) return;
    this.opened = true;
    this.scene.tweens.killTweensOf(this.glow);
    this.glow.destroy();

    if (this.variant === 'treasure') {
      if (this.scene.textures.exists('chest-1')) this.setTexture('chest-1');
      this.scene.tweens.add({ targets: this, scaleY: this.scaleY * 1.12, duration: 90, yoyo: true });
      return;
    }

    this.scene.tweens.killTweensOf(this);
    const cam = this.scene.cameras.main;
    this.scene.tweens.add({
      targets: this,
      x: cam.worldView.centerX,
      y: cam.worldView.centerY - 40,
      angle: 360,
      displayWidth: 170,
      displayHeight: 170,
      duration: 750,
      ease: 'Cubic.easeInOut',
    });
  }
}
