import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { ANIM, SFX } from '@/content/assets';
import type { GameScene } from '@/scenes/GameScene';

/** Every pickup kind, its look, its value, and its sound. */
export const PICKUPS = {
  silver: { anim: ANIM.coinSilver, points: 10, counts: true, sound: SFX.coin, tint: 0xdfe8f2, size: 20 },
  gold: { anim: ANIM.coinGold, points: 50, counts: true, sound: SFX.coin, tint: 0xffd166, size: 20 },
  gem: { anim: ANIM.gem, points: 250, counts: false, sound: SFX.gem, tint: 0xff6fa0, size: 26 },
} as const;

export type PickupKind = keyof typeof PICKUPS;

export function isPickupKind(value: unknown): value is PickupKind {
  return typeof value === 'string' && value in PICKUPS;
}

/**
 * A spinning collectible: silver coin, gold coin, or gem.
 *
 * Pickups live in `scene.groups.coins`, which the game scene overlaps against
 * the player. They bob, and pop with a burst and floating score when taken.
 */
export class Coin extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly kind: PickupKind;
  collected = false;

  constructor(scene: GameScene, x: number, y: number, kind: PickupKind = 'silver') {
    const info = PICKUPS[kind];
    super(scene, x, y, `${info.anim}-0`);
    this.kind = kind;
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.items);
    if (kind !== 'gem') this.setScale(1.25);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    // Body values are in frame pixels; Arcade applies the sprite scale.
    const radius = info.size / 2;
    this.body.setCircle(radius, this.width / 2 - radius, this.height / 2 - radius);

    if (scene.anims.exists(info.anim)) {
      // Random start frame: a row of coins should not spin in lockstep.
      this.play({ key: info.anim, startFrame: Math.floor(Math.random() * 4) });
    }

    scene.groups.coins.add(this);

    scene.tweens.add({
      targets: this,
      y: y - 6,
      duration: 800,
      delay: Math.random() * 500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  get points(): number {
    return PICKUPS[this.kind].points;
  }

  get counts(): boolean {
    return PICKUPS[this.kind].counts;
  }

  get sound(): string {
    return PICKUPS[this.kind].sound;
  }

  get burstTint(): number {
    return PICKUPS[this.kind].tint;
  }

  /** Returns false if already taken (overlap can fire twice in a frame). */
  collect(): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.anims.timeScale = 3;
    this.scene.tweens.add({
      targets: this,
      y: this.y - 28,
      alpha: 0,
      scale: this.scale * 1.6,
      duration: 260,
      ease: 'Quad.easeOut',
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
