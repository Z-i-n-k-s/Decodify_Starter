import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

export interface PuppetSpec {
  /** Any texture of the right frame size; the physics sprite itself is hidden. */
  texture: string;
  /** Hitbox in world pixels. */
  bodyWidth: number;
  bodyHeight: number;
  /** Art scale for the visual. */
  scale: number;
  /**
   * Horizontal shift of the art (scaled px) toward the facing side, for art
   * whose torso is off-centre (a spear or club on one side).
   */
  artShiftX?: number;
  /** Vertical shift of the art's feet, px (positive = lower). */
  artShiftY?: number;
}

/**
 * An enemy drawn by a separate "visual" sprite that follows an invisible
 * physics body, the same split the hero uses. All the juice (bob, lean,
 * squash, stretch, flashes) goes on the visual, so it never changes the
 * hitbox or makes the body jitter on the floor.
 *
 * Used by the fortress enemies, whose art has very few frames.
 */
export abstract class Puppet extends Enemy {
  protected readonly visual: Phaser.GameObjects.Sprite;
  protected readonly spec: PuppetSpec;
  protected dir: -1 | 1 = -1;

  constructor(scene: GameScene, x: number, y: number, spec: PuppetSpec) {
    super(scene, x, y, spec.texture);
    this.spec = spec;
    this.setVisible(false);

    // Join the group first: Arcade groups reset body defaults on add.
    scene.groups.enemies.add(this);
    const fw = this.frame.realWidth;
    const fh = this.frame.realHeight;
    this.body.setSize(spec.bodyWidth, spec.bodyHeight);
    this.body.setOffset((fw - spec.bodyWidth) / 2, fh - spec.bodyHeight);
    // Feet on the floor of the tile.
    this.y = y + GAME.TILE_SIZE / 2 - fh / 2;

    this.visual = scene.add
      .sprite(x, y, spec.texture)
      .setOrigin(0.5, 1)
      .setScale(spec.scale)
      .setDepth(DEPTH.enemies);
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncVisual, this);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncVisual, this);
      this.visual.destroy();
    });
    this.syncVisual();
  }

  protected get facing(): 'left' | 'right' {
    return this.dir > 0 ? 'right' : 'left';
  }

  /** Place the art on the body's feet, every frame after physics. */
  protected syncVisual(): void {
    if (!this.visual.active || !this.body) return;
    this.visual.setPosition(
      this.body.center.x + this.dir * (this.spec.artShiftX ?? 0),
      this.body.bottom + (this.spec.artShiftY ?? 0),
    );
  }

  /** Play an animation on the visual (no-op if it is missing). */
  protected playOn(key: string, restart = false): void {
    if (!this.scene.anims.exists(key)) return;
    if (!restart && this.visual.anims.currentAnim?.key === key && this.visual.anims.isPlaying) return;
    this.visual.play(key);
  }

  /** Scale relative to the art scale (1 = normal). */
  protected setLook(sx: number, sy: number): void {
    this.visual.setScale(this.spec.scale * sx, this.spec.scale * sy);
  }

  /** Tween back toward a relative scale. */
  protected easeLook(sx: number, sy: number, duration: number): void {
    this.scene.tweens.add({
      targets: this.visual,
      scaleX: this.spec.scale * sx,
      scaleY: this.spec.scale * sy,
      duration,
      ease: 'Quad.easeOut',
    });
  }

  /** A short white flash (a tell, or a hit). */
  protected flash(ms = 70, color = 0xffffff): void {
    this.visual.setTintFill(color);
    this.scene.time.delayedCall(ms, () => this.visual.active && this.visual.clearTint());
  }

  /** Is there floor just ahead of its feet in direction `dir`? */
  protected groundAhead(dir: -1 | 1 = this.dir): boolean {
    const scene = this.scene as GameScene;
    return scene.isGroundAt(this.body.center.x + dir * (this.body.halfWidth + 6), this.body.bottom + 4);
  }

  /** Knocked out: the art pops up, spins over and fades; the body goes with it. */
  protected override knockOut(spin = 360, duration = 650): void {
    this.alive = false;
    this.visual.anims.pause();
    const scene = this.scene as GameScene;
    const hero = scene.player;
    const away = hero && hero.body.center.x > this.body.center.x ? -1 : 1;
    this.body.checkCollision.none = true;
    this.body.setAllowGravity(true);
    this.body.setVelocity(away * 140, -380);
    this.visual.setTint(0xffb0b0);
    this.scene.tweens.add({ targets: this.visual, angle: away * spin * (duration / 1000), duration });
    this.scene.tweens.add({
      targets: this.visual,
      alpha: 0,
      delay: duration * 0.4,
      duration: duration * 0.6,
      onComplete: () => this.destroy(),
    });
  }

  override kill(): void {
    if (!this.alive) return;
    this.hitSpark();
    this.knockOut();
  }
}
