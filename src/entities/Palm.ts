import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { ANIM, PALM_VARIANTS, type PalmVariant } from '@/content/assets';
import type { GameScene } from '@/scenes/GameScene';

export function isPalmVariant(value: unknown): value is PalmVariant {
  return typeof value === 'string' && (PALM_VARIANTS as string[]).includes(value);
}

/**
 * Decorative swaying palm. No physics. Placed on the tile it stands on top of
 * (bottom-anchored), so `"y"` is the empty tile above the ground, like a goal.
 * `bg` variants sit behind the islands, the rest in front of the sky.
 */
export class Palm extends Phaser.GameObjects.Sprite {
  constructor(scene: GameScene, x: number, y: number, variant: PalmVariant, flip = false) {
    super(scene, x, y + GAME.TILE_SIZE / 2 + 4, `palm-${variant}-0`);
    this.setOrigin(0.5, 1);
    this.setFlipX(flip);
    const behind = variant.startsWith('bg');
    this.setDepth(behind ? DEPTH.decoBack : DEPTH.tiles - 1);
    if (behind) this.setAlpha(0.85);
    scene.add.existing(this);

    const key = ANIM.palm(variant);
    if (scene.anims.exists(key)) this.play({ key, startFrame: Math.floor(Math.random() * 4) });
  }
}
