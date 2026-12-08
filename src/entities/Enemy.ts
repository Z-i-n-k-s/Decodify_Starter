import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';

/** What landed the blow. */
export type HitSource = 'sword' | 'stomp';

/**
 * Base class for anything the player can stomp.
 *
 * Subclasses implement `tick(time, delta)` and get physics, death handling and
 * a squashed "defeated" animation for free.
 *
 * Adding a new enemy is three small steps — see docs/CHALLENGES.md, challenge 2.
 */
export abstract class Enemy extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  alive = true;
  points = 100;
  /** How fast the enemy patrols, px/s. */
  speed = 60;

  constructor(scene: Phaser.Scene, x: number, y: number, texture: string, frame = 0) {
    super(scene, x, y, texture, frame);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies);
    this.body.setCollideWorldBounds(false);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.alive) this.tick(time, delta);
  }

  protected abstract tick(time: number, delta: number): void;

  /**
   * Take a hit from the hero. Returns true if it killed the enemy (the scene
   * then awards `points`). One hit kills by default; tougher enemies override.
   */
  hit(_source: HitSource, _time: number): boolean {
    this.kill();
    return true;
  }

  /** True while touching it should not hurt the hero (e.g. just after a hit). */
  isHarmless(_time: number): boolean {
    return false;
  }

  /** True while it can't be damaged (e.g. reeling from the last hit). */
  isInvulnerable(_time: number): boolean {
    return false;
  }

  /**
   * Called when the hero touches it (and is not stomping). Return true if the
   * enemy handled the contact itself (a grab, say); false to hurt the hero.
   */
  onTouchHero(_time: number): boolean {
    return false;
  }

  /** Extra area that hurts the hero right now (a spear thrust, a club swing). */
  dangerZone(_time: number): Phaser.Geom.Rectangle | null {
    return null;
  }

  /** Small white impact star (fortress hit spark art) at its body. */
  protected hitSpark(): void {
    const scene = this.scene;
    if (!scene.anims.exists('hit-spark')) return;
    const fx = scene.add
      .sprite(this.body.center.x, this.body.center.y - 6, 'hit-spark-0')
      .setScale(2)
      .setDepth(DEPTH.effects);
    fx.play('hit-spark');
    fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
  }

  /**
   * Knocked out on dry land: pops up, spins over and fades, then is removed.
   * No collisions after this.
   */
  protected knockOut(spin = 360, duration = 650): void {
    this.alive = false;
    this.anims.stop();
    const scene = this.scene as GameScene;
    const hero = scene.player;
    const away = hero && hero.body.center.x > this.x ? -1 : 1;
    this.body.checkCollision.none = true;
    this.body.setAllowGravity(true);
    this.body.setVelocity(away * 140, -380);
    this.body.setAngularVelocity(away * spin);
    this.setTint(0xffb0b0);
    scene.tweens.add({ targets: this, alpha: 0, delay: duration * 0.4, duration: duration * 0.6, onComplete: () => this.destroy() });
  }

  /** Stomped: flatten, fade, then remove. */
  kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(false);
    this.scene.tweens.add({
      targets: this,
      scaleY: 0.15,
      alpha: 0,
      y: this.y + 10,
      duration: 160,
      onComplete: () => this.destroy(),
    });
  }

  /**
   * Defeated over the sea: knocked up and away from the hero, spinning, and
   * dropping behind the terrain into the water with a splash, then removed.
   */
  protected tumbleIntoSea(spin = 420): void {
    this.alive = false;
    this.anims.stop();
    const scene = this.scene as GameScene;
    const hero = scene.player;
    const away = hero && hero.body.center.x > this.x ? -1 : 1;
    // Behind the terrain and the water, so it falls "into" the sea.
    this.setDepth(DEPTH.decoBack + 1);
    this.body.checkCollision.none = true;
    this.body.setImmovable(false);
    this.body.setAllowGravity(true);
    this.body.setVelocity(away * 150, -520);
    this.body.setAngularVelocity(away * spin);

    const tile = GAME.TILE_SIZE;
    let splashed = false;
    const watch = scene.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        if (!this.active) {
          watch.remove();
          return;
        }
        // Splash the first time it drops into a sea tile.
        if (!splashed && this.body.velocity.y > 0 && scene.level.kindAtPx(this.x, this.y) === 'water') {
          splashed = true;
          const surface = Math.floor(this.y / tile) * tile + tile * 0.4;
          scene.splash(this.x, surface);
          this.body.setVelocity(this.body.velocity.x * 0.3, 120);
          this.body.setAllowGravity(false);
          this.body.setAngularVelocity(this.body.angularVelocity * 0.3);
          scene.tweens.add({ targets: this, alpha: 0, duration: 600, onComplete: () => this.destroy() });
        }
        if (this.y > scene.physics.world.bounds.bottom + 120) {
          watch.remove();
          this.destroy();
        }
      },
    });
  }
}
