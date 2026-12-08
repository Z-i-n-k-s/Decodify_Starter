import Phaser from 'phaser';
import { registerGameAnimations } from '@/content/assets';
import { TEX } from '@/core/textures';

/**
 * Register every animation once, after all textures exist: the asset-driven
 * hero, pickups, water, and palms, plus the generated walker.
 */
export function registerAnimations(scene: Phaser.Scene): void {
  registerGameAnimations(scene);

  if (!scene.anims.exists('walker-walk')) {
    scene.anims.create({
      key: 'walker-walk',
      frames: [
        { key: TEX.walker, frame: 0 },
        { key: TEX.walker, frame: 1 },
      ],
      frameRate: 6,
      repeat: -1,
    });
  }
}
