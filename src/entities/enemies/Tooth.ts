import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { ANIM } from '@/content/assets';
import { Puppet } from '@/entities/enemies/Puppet';
import type { GameScene } from '@/scenes/GameScene';

/** Tooth numbers. */
export const TOOTH = {
  scale: 1.2,
  points: 200,
  /** Scurries at the hero once it sees them, px/s. */
  chaseSpeed: 120,
  sightTiles: 5,
  /** How long it hangs on before the bite lands, ms. Slash it to break free. */
  grabMs: 950,
  /** After a bite it backs off and can't grab again for this long, ms. */
  cooldownMs: 1700,
};

type Mode = 'idle' | 'chase' | 'grab' | 'retreat';

/**
 * A biting blob. Sits bouncing (8-frame idle) until it sees the hero, then
 * scurries at them. On contact it latches on: the hero is held in place and
 * it chomps a few times, then the bite lands (a lost life) and it hops back.
 * One hit (sword or stomp) kills it, and slashing it mid-grab frees the hero
 * with no damage.
 */
export class Tooth extends Puppet {
  private mode: Mode = 'idle';
  private grabUntil = 0;
  private nextGrabAt = 0;
  private chomp?: Phaser.Tweens.Tween;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, {
      texture: 'tooth-idle-0',
      bodyWidth: 40,
      bodyHeight: 38,
      scale: TOOTH.scale,
    });
    this.points = TOOTH.points;
    this.speed = TOOTH.chaseSpeed;
    this.playOn(ANIM.toothIdle);
    // Start each tooth at a different point of its bounce.
    if (this.visual.anims.currentAnim) this.visual.anims.setProgress(Math.random());
  }

  /* ------------------------------------------------------------- combat */

  override isHarmless(): boolean {
    // Mid-grab and while backing off, touching it doesn't hurt on top of the bite.
    return this.mode === 'grab' || this.mode === 'retreat';
  }

  override onTouchHero(time: number): boolean {
    const scene = this.scene as GameScene;
    const hero = scene.player;
    if (!this.alive || hero.dead || hero.isInvulnerable(time) || time < this.nextGrabAt) return false;
    this.startGrab(time);
    return true;
  }

  override kill(): void {
    if (!this.alive) return;
    this.release();
    this.hitSpark();
    this.knockOut();
  }

  /* -------------------------------------------------------------- brain */

  protected tick(time: number, delta: number): void {
    const scene = this.scene as GameScene;
    const hero = scene.player;
    const onGround = this.body.blocked.down || this.body.touching.down;
    if (this.y > scene.physics.world.bounds.bottom + 100) {
      this.destroy();
      return;
    }

    if (this.mode === 'grab') {
      if (!hero || hero.dead) {
        this.release();
        this.mode = 'idle';
        return;
      }
      // Hang on to the hero's side.
      const side = this.dir > 0 ? -1 : 1;
      this.body.setVelocity(0, 0);
      this.x = hero.body.center.x + side * (hero.body.halfWidth + this.body.halfWidth - 10);
      this.y = hero.body.bottom - this.frame.realHeight / 2;
      this.body.updateFromGameObject();
      if (time >= this.grabUntil) this.bite(time);
      return;
    }

    if (this.mode === 'retreat') {
      if (onGround && time > this.grabUntil + 250) {
        this.mode = 'idle';
        this.body.setVelocityX(0);
      }
      this.animate(delta);
      return;
    }

    const dx = hero ? hero.body.center.x - this.body.center.x : 0;
    const dy = hero ? hero.body.bottom - this.body.bottom : 0;
    const sees = !!hero && !hero.dead && Math.abs(dy) < 80 && Math.abs(dx) < TOOTH.sightTiles * GAME.TILE_SIZE;
    this.mode = sees && time >= this.nextGrabAt ? 'chase' : 'idle';

    let target = 0;
    if (this.mode === 'chase' && Math.abs(dx) > 6) {
      this.dir = dx > 0 ? 1 : -1;
      target = this.groundAhead() ? this.dir * TOOTH.chaseSpeed : 0;
    }
    if (!onGround) target = this.body.velocity.x;
    const vx = this.body.velocity.x;
    const step = 520 * (delta / 1000);
    this.body.setVelocityX(vx + Phaser.Math.Clamp(target - vx, -step, step));
    if (onGround && !this.groundAhead(Math.sign(this.body.velocity.x) >= 0 ? 1 : -1) && Math.abs(this.body.velocity.x) > 1) {
      this.body.setVelocityX(0);
    }
    this.animate(delta);
  }

  /** Idle bounce when still; the side-on run (faster when faster) when moving. */
  private animate(_delta: number): void {
    const speed = Math.abs(this.body.velocity.x);
    if (speed > 15) {
      this.playOn(ANIM.toothRun(this.facing));
      this.visual.anims.timeScale = Phaser.Math.Clamp(speed / TOOTH.chaseSpeed, 0.6, 1.2);
      this.visual.setAngle(this.dir * 4);
    } else {
      this.playOn(ANIM.toothIdle);
      this.visual.anims.timeScale = 1;
      this.visual.setAngle(0);
    }
  }

  /* ---------------------------------------------------------------- grab */

  private startGrab(time: number): void {
    const scene = this.scene as GameScene;
    const hero = scene.player;
    this.mode = 'grab';
    this.grabUntil = time + TOOTH.grabMs;
    this.dir = hero.body.center.x > this.body.center.x ? 1 : -1;
    this.body.setAllowGravity(false);
    hero.hold(this.grabUntil);

    // Chomp, chomp, chomp: mouth-open run frame, pulsing.
    this.visual.anims.stop();
    this.visual.setTexture(`tooth-run-${this.facing}-2`);
    this.visual.setAngle(this.dir * 10);
    this.chomp?.remove();
    this.chomp = scene.tweens.add({
      targets: this.visual,
      scaleX: this.spec.scale * 1.18,
      scaleY: this.spec.scale * 0.84,
      duration: 110,
      yoyo: true,
      repeat: -1,
      ease: 'Quad.easeInOut',
      onYoyo: () => scene.cameras.main.shake(60, 0.002),
    });
    scene.popText(this.body.center.x, this.body.top - 16, 'GRAB! Slash it!', '#ffb0b0');
  }

  private bite(time: number): void {
    const scene = this.scene as GameScene;
    this.release();
    this.flash(90, 0xff6060);
    scene.hurtPlayer(this.body.center.x);
    // Hop back and catch its breath.
    this.mode = 'retreat';
    this.grabUntil = time;
    this.nextGrabAt = time + TOOTH.cooldownMs;
    this.body.setAllowGravity(true);
    this.body.setVelocity(-this.dir * 200, -280);
  }

  /** Let go of the hero (bite, death, or the hero died). */
  private release(): void {
    this.chomp?.remove();
    this.chomp = undefined;
    this.setLook(1, 1);
    this.visual.setAngle(0);
    const hero = (this.scene as GameScene).player;
    if (this.mode === 'grab' && hero) hero.hold(0);
  }
}
