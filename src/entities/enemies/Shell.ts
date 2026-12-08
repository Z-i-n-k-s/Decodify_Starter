import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { ANIM, type Facing } from '@/content/assets';
import { Enemy } from '@/entities/Enemy';
import { Pearl } from '@/entities/Pearl';
import type { GameScene } from '@/scenes/GameScene';

export interface ShellOptions {
  /** `left` / `right` = fixed, `auto` = turns to face the hero before each shot. */
  facing?: Facing | 'auto';
  /** Time between shots, ms. */
  delay?: number;
  /** Starts shooting when the hero is within this many tiles. */
  range?: number;
}

/**
 * A clam turret. Sits on the ground, waits for the hero to come in range,
 * turns to face them, and spits a pearl straight at where they stand. It
 * fires again only after that pearl has hit something, and at least `delay` ms
 * after the last shot.
 *
 * Stomp it or hit it with the sword to defeat it; touching it from the side
 * hurts. Each shot also has a short "tell" (the mouth opening) before the
 * pearl leaves, so a sharp player can react.
 */
export class Shell extends Enemy {
  private facing: Facing;
  private readonly autoFace: boolean;
  private readonly delay: number;
  private readonly rangePx: number;
  private nextShotAt: number;
  private shooting = false;
  /** The pearl in flight. The shell waits until it is gone before firing again. */
  private pearl?: Pearl;

  constructor(scene: GameScene, x: number, y: number, options: ShellOptions = {}) {
    const facing: Facing = options.facing === 'right' ? 'right' : 'left';
    super(scene, x, y, 'shell-idle-left-0');
    this.facing = facing;
    this.autoFace = options.facing === undefined || options.facing === 'auto';
    this.delay = options.delay ?? 2400;
    this.rangePx = (options.range ?? 9) * GAME.TILE_SIZE;
    this.points = 150;
    this.speed = 0;
    // Staggered start so a row of shells does not fire in unison.
    this.nextShotAt = scene.time.now + 900 + Math.random() * 600;

    // Join the group first: Arcade groups reset body defaults on add.
    scene.groups.enemies.add(this);

    // 76×46 art: sit on the floor of the tile.
    this.setOrigin(0.5, 1);
    this.y = y + GAME.TILE_SIZE / 2;
    this.body.setSize(52, 34);
    this.body.setOffset(12, 12);
    this.body.setImmovable(true);
    this.body.setAllowGravity(false);
    this.showIdle();
  }

  protected tick(time: number): void {
    const scene = this.scene as GameScene;
    const hero = scene.player;
    if (!hero || hero.dead || this.shooting) return;
    // One pearl at a time: reload only once the last one has hit or landed.
    if (this.pearl?.alive) {
      this.nextShotAt = Math.max(this.nextShotAt, time + 600);
      return;
    }
    if (time < this.nextShotAt) return;

    const dx = hero.body.center.x - this.x;
    const dy = hero.body.center.y - (this.y - 20);
    if (Math.abs(dx) > this.rangePx || Math.abs(dy) > this.rangePx * 0.6) return;

    if (this.autoFace) this.facing = dx < 0 ? 'left' : 'right';
    // A fixed shell only fires at a hero in front of it.
    else if ((this.facing === 'left') !== dx < 0) return;

    this.shoot(time);
  }

  private shoot(time: number): void {
    this.shooting = true;
    this.nextShotAt = time + this.delay;
    const key = ANIM.shellAttack(this.facing);
    if (!this.scene.anims.exists(key)) {
      this.spawnPearl();
      this.shooting = false;
      return;
    }
    this.play(key);
    // Frame 3 is the mouth fully open: that's when the pearl leaves.
    const onFrame = (_a: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (frame.index === 3) this.spawnPearl();
    };
    this.on(Phaser.Animations.Events.ANIMATION_UPDATE, onFrame);
    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      this.off(Phaser.Animations.Events.ANIMATION_UPDATE, onFrame);
      this.shooting = false;
      if (this.alive) this.showIdle();
    });
  }

  private spawnPearl(): void {
    if (!this.alive) return;
    const scene = this.scene as GameScene;
    const hero = scene.player;
    const dir = this.facing === 'left' ? -1 : 1;
    const mouthX = this.x + dir * 30;
    const mouthY = this.y - 22;
    // Aim at where the hero is right now; the pearl does not follow after.
    const targetX = hero ? hero.body.center.x : mouthX + dir * 200;
    const targetY = hero ? hero.body.center.y : mouthY;
    this.pearl = new Pearl(scene, mouthX, mouthY, targetX, targetY);
    this.setScale(1.08, 0.92);
    this.scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 140 });
  }

  /** Defeated (stomped or slashed): flips over and tumbles into the sea. */
  override kill(): void {
    if (!this.alive) return;
    this.off(Phaser.Animations.Events.ANIMATION_UPDATE);
    this.setFlipY(true);
    this.setOrigin(0.5, 0.5);
    this.y -= this.displayHeight / 2;
    this.tumbleIntoSea();
  }

  private showIdle(): void {
    this.anims.stop();
    this.setTexture(`shell-idle-${this.facing}-0`);
  }
}
