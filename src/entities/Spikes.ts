import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { ART } from '@/content/assets';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Floor spikes. Overlapping the points kills the player.
 *
 * The art fills the lower half of its 64 px tile; the hitbox is a little
 * smaller than the drawn points so a near-miss reads as a miss.
 */
export class Spikes extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, ART.spikes);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.hazards);

    this.body.setSize(48, 18);
    this.body.setOffset(8, 46);
    scene.groups.hazards.add(this);
  }
}
