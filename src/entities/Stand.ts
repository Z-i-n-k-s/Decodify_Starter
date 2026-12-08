import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { ART } from '@/content/assets';
import type { GameScene } from '@/scenes/GameScene';

export type StandKind = keyof typeof ART.stands;

export function isStandKind(value: unknown): value is StandKind {
  return typeof value === 'string' && value in ART.stands;
}

/** Art is drawn a bit bigger than the source so the planks are easy to land on. */
export const STAND_SCALE = 1.35;

/**
 * A wooden stand in the flooded hold: a plank top on crossed legs.
 *
 * Only the plank is solid, and only from above, so the hero (and crabs) stand
 * on it and the hero can jump up through it from below. The legs are scenery
 * and run down into the water (drawn behind the water, so the sea hides them).
 *
 * Placement: `x`/`y` is a tile. The plank top lines up with the top of that
 * tile, the same as a ground tile, so anything standing on it goes in the
 * tile above.
 */
export class Stand extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  readonly kind: StandKind;

  constructor(scene: GameScene, x: number, y: number, kind: StandKind = 'medium', scale = STAND_SCALE) {
    const top = y - GAME.TILE_SIZE / 2;
    super(scene, x, top, ART.stands[kind]);
    this.kind = kind;

    // The top 2 art rows are the plank's rounded edge.
    this.setOrigin(0.5, 0).setScale(scale);
    this.y = top - 2 * scale;
    this.setDepth(DEPTH.tiles);

    scene.add.existing(this);
    scene.physics.add.existing(this);
    // Join the group first: Arcade groups reset body defaults on add.
    scene.groups.platforms.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    // Plank only (unscaled art pixels; the body scales with the image).
    this.body.setSize(this.width - 6, 18);
    this.body.setOffset(3, 2);
    this.body.checkCollision.down = false;
    this.body.checkCollision.left = false;
    this.body.checkCollision.right = false;
  }

  /** World y of the walkable surface. */
  get surfaceY(): number {
    return this.body.top;
  }

  /** True if (px, py) is on this plank's surface (within a few px). */
  supports(px: number, py: number): boolean {
    const b = this.body;
    return px >= b.left && px <= b.right && Math.abs(py - b.top) <= 8;
  }
}
