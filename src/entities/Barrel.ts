import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { ANIM, SFX } from '@/content/assets';
import { audio } from '@/systems/Audio';
import type { GameScene } from '@/scenes/GameScene';

/** Barrel timings, ms. */
export const BARREL = {
  /** Art scale: bigger than the source so it is an easy target to land on. */
  scale: 1.35,
  /** Wobble after the hero lands, before it starts going down. */
  warnMs: 900,
  /** How long the slow sink takes. The lid stays solid for most of it. */
  sinkMs: 2000,
  /** How long it stays under water. */
  sunkMs: 2000,
  /** How far the barrel sinks below its resting point, px. */
  sinkDepth: 74,
  /** The lid stops holding the hero once it has dropped this far (at the waterline). */
  lidUnderAt: 42,
};

type BarrelState = 'float' | 'warn' | 'sinking' | 'sunk' | 'rising';

/**
 * A floating barrel: a stepping stone across the sea. Land on it and it
 * wobbles, then slowly settles into the sea, carrying the hero down with it. A moment later it bobs back up. Only its
 * lid is solid, so you can jump up through it from below.
 *
 * Place it in the empty tile just above the water surface.
 */
export class Barrel extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  private phase: BarrelState = 'float';
  private readonly restY: number;
  private bob?: Phaser.Tweens.Tween;
  private readonly visual: Phaser.GameObjects.Sprite;

  constructor(scene: GameScene, x: number, y: number) {
    // Bottom of the barrel sits ~20 px into the water surface below its tile.
    const restY = y + GAME.TILE_SIZE / 2 + 20;
    super(scene, x, restY, 'barrel-0');
    this.restY = restY;
    this.setOrigin(0.5, 1).setVisible(false);

    scene.add.existing(this);
    scene.physics.add.existing(this);
    // Join the group first: Arcade groups reset body defaults on add.
    scene.groups.platforms.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    // The lid, sized to the scaled art (art spans x 5..57, y 11..57 of the
    // 62×58 frame). The physics sprite itself stays unscaled and hidden.
    const lidWidth = Math.round(52 * BARREL.scale);
    const lidTop = 58 - Math.round(47 * BARREL.scale);
    this.body.setSize(lidWidth, 24);
    this.body.setOffset(31 - lidWidth / 2, lidTop);
    this.body.checkCollision.down = false;
    this.body.checkCollision.left = false;
    this.body.checkCollision.right = false;

    // Separate sprite for the animation, so the sink can dip below the body.
    this.visual = scene.add
      .sprite(x, restY, 'barrel-0')
      .setOrigin(0.5, 1)
      .setScale(BARREL.scale)
      .setDepth(DEPTH.platforms);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.visual.destroy());

    this.startBob();
  }

  /** Lid top in world pixels (for tests and the rider check). */
  get lidTop(): number {
    return this.body.top;
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.visual.x = this.x;
    if (this.phase !== 'sunk' && this.phase !== 'rising') this.visual.y = this.y;

    if (this.phase === 'float' && this.heroStanding()) this.warn();
  }

  private heroStanding(): boolean {
    const hero = (this.scene as GameScene).player;
    if (!hero || hero.dead || !this.body.enable) return false;
    const h = hero.body;
    const onTop = Math.abs(h.bottom - this.body.top) < 6 && (h.blocked.down || h.touching.down);
    return onTop && h.right > this.body.left && h.left < this.body.right;
  }

  private startBob(): void {
    this.bob?.remove();
    this.y = this.restY;
    this.bob = this.scene.tweens.add({
      targets: this,
      y: this.restY - 4,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private warn(): void {
    this.phase = 'warn';
    this.visual.setTexture('barrel-1');
    // Wobble: a visual shake while it still holds the hero.
    this.scene.tweens.add({
      targets: this.visual,
      angle: { from: -6, to: 6 },
      duration: 90,
      yoyo: true,
      repeat: Math.floor(BARREL.warnMs / 180),
      onComplete: () => this.visual.setAngle(0),
    });
    this.scene.time.delayedCall(BARREL.warnMs, () => this.sink());
  }

  /**
   * Slow sink: the barrel (lid included) settles into the sea over
   * `sinkMs`, carrying the hero down with it. The lid only lets go once it
   * reaches the waterline, so there is plenty of time to jump off.
   */
  private sink(): void {
    if (!this.active) return;
    this.phase = 'sinking';
    this.bob?.remove();
    audio.play(this.scene, SFX.jump, { volume: 0.25, rate: 0.55 });
    if (this.scene.anims.exists(ANIM.barrelSink)) {
      this.visual.play(ANIM.barrelSink);
      this.visual.anims.msPerFrame = BARREL.sinkMs / 3;
    }
    this.scene.tweens.add({
      targets: this,
      y: this.restY + BARREL.sinkDepth,
      duration: BARREL.sinkMs,
      ease: 'Sine.easeIn',
      onUpdate: () => {
        if (this.body.enable && this.y >= this.restY + BARREL.lidUnderAt) this.body.enable = false;
      },
      onComplete: () => {
        this.phase = 'sunk';
        this.body.enable = false;
        this.visual.setVisible(false);
        this.scene.time.delayedCall(BARREL.sunkMs, () => this.rise());
      },
    });
  }

  private rise(): void {
    if (!this.active) return;
    this.phase = 'rising';
    this.visual.anims.stop();
    this.visual.setTexture('barrel-0').setVisible(true).setAlpha(0);
    this.visual.y = this.restY + BARREL.sinkDepth;
    this.scene.tweens.add({
      targets: this.visual,
      y: this.restY,
      alpha: 1,
      duration: 600,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.phase = 'float';
        this.startBob();
        this.body.enable = true;
        this.body.updateFromGameObject();
      },
    });
  }
}
