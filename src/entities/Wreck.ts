import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { ART } from '@/content/assets';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Background shipwreck: the hull half-sunk in the sea with a rope ladder
 * hanging off the side. Scenery only: no body, never collides, drawn behind
 * the water so the sea hides its lower half. `x`/`y` is the tile the
 * waterline runs through; `scale` resizes it; `flip` mirrors it.
 */
export class Wreck extends Phaser.GameObjects.Container {
  constructor(scene: GameScene, x: number, y: number, scale = 1.35, flip = false) {
    // Waterline: the bottom of the given tile, plus a little so the hull sits in the sea.
    super(scene, x, y + GAME.TILE_SIZE / 2 + 26);

    const hull = scene.add.image(0, 0, ART.shipHull).setOrigin(0.5, 1).setScale(scale);
    // Slightly dimmed and cooled so it reads as background, not a platform.
    hull.setTint(0xd9c6e6);
    const side = flip ? 1 : -1;
    const ladder = scene.add
      .image(side * hull.displayWidth * 0.28, -hull.displayHeight * 0.52, ART.ropeLadder)
      .setOrigin(0.5, 0)
      .setScale(scale * 0.8)
      .setTint(0xd9c6e6);

    hull.setFlipX(flip);
    this.add([hull, ladder]);
    // Half-sunk: push the hull down so the sea covers its lower half, and
    // keep it listing toward the bow so it reads as a wreck, not a dock.
    this.y += hull.displayHeight * 0.42;
    const lean = flip ? 7 : -7;
    this.setAngle(lean);
    this.setDepth(DEPTH.decoBack - 1);
    scene.add.existing(this);

    // Gentle list in the swell.
    scene.tweens.add({
      targets: this,
      angle: { from: lean - 1.2, to: lean + 1.2 },
      y: this.y + 4,
      duration: 2600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
}
