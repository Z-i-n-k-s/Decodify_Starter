import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { ART } from '@/content/assets';
import type { GameScene } from '@/scenes/GameScene';

/**
 * An extra life. Pulses so it reads as "special". At max lives it still pops
 * but gives points instead (handled by GameScene).
 */
export class Heart extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  collected = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, ART.heart);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Source art is 512 px; show it at ~36 px.
    const scale = 36 / this.width;
    this.setScale(scale).setDepth(DEPTH.items);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setCircle(this.width * 0.4, this.width * 0.1, this.height * 0.1);

    scene.groups.hearts.add(this);

    scene.tweens.add({
      targets: this,
      scale: scale * 1.15,
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  collect(): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: this.y - 40,
      alpha: 0,
      scale: this.scale * 1.8,
      duration: 340,
      ease: 'Quad.easeOut',
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
