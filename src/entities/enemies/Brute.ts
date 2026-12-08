import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { ANIM } from '@/content/assets';
import type { HitSource } from '@/entities/Enemy';
import { Puppet } from '@/entities/enemies/Puppet';
import type { GameScene } from '@/scenes/GameScene';

/** Brute (boss) numbers. */
export const BRUTE = {
  scale: 1.6,
  hp: 4,
  points: 1500,
  walkSpeed: 70,
  /** After losing half its health it moves and swings faster. */
  enragedSpeed: 100,
  /** Wakes when the hero comes this close, in tiles. */
  wakeTiles: 8,
  /** Swings when the hero is this close in front, px (body edge to body edge). */
  swingRange: 64,
  windupMs: 620,
  enragedWindupMs: 480,
  smashMs: 260,
  /** Panting after a swing: the opening to hit it, ms. */
  recoverMs: 700,
  cooldownMs: 1500,
  enragedCooldownMs: 1100,
  /** Reeling after a hit (can't hurt or be hurt), ms. */
  staggerMs: 520,
  /** Club reach past its body, px. */
  reach: 70,
};

type Mode = 'dormant' | 'stalk' | 'windup' | 'smash' | 'recover' | 'stagger';

/**
 * The vault guard. Sleeps until the hero walks into its hall, then a boss
 * health bar drops in and it stalks them. It telegraphs every swing (raised
 * club, red glow), smashes with a lunge, then pants for a moment: the window
 * to hit back. Four hits (sword or stomp) beat it; at half health it gets
 * angry and quicker. Beating it unlocks the treasure chest.
 *
 * Its art is two walk drawings and one attack pose per side, so code adds
 * the weight: a slow heavy bob, footstep shakes, a wind-up lean and stretch,
 * a squash on the smash and a stagger on every hit.
 */
export class Brute extends Puppet {
  private hp = BRUTE.hp;
  private mode: Mode = 'dormant';
  private modeUntil = 0;
  private nextSwingAt = 0;
  private enraged = false;
  private walkPhase = 0;
  private bar?: BossBar;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, {
      texture: 'brute-walk-left-0',
      bodyWidth: 56,
      bodyHeight: 92,
      scale: BRUTE.scale,
    });
    this.points = BRUTE.points;
    this.speed = BRUTE.walkSpeed;
    this.visual.setTexture('brute-walk-left-0');
    // Steps you can feel.
    this.visual.on(Phaser.Animations.Events.ANIMATION_UPDATE, () => this.footstep());
  }

  /** True once the hero has woken it (read by the Level 4 banter). */
  get awake(): boolean {
    return this.mode !== 'dormant';
  }

  /** True after it lost half its health (read by the Level 4 banter). */
  get isEnraged(): boolean {
    return this.enraged;
  }

  /* ------------------------------------------------------------- combat */

  override isHarmless(): boolean {
    return this.mode === 'stagger';
  }

  override isInvulnerable(): boolean {
    return this.mode === 'stagger';
  }

  override dangerZone(): Phaser.Geom.Rectangle | null {
    if (this.mode !== 'smash') return null;
    const b = this.body;
    const x = this.dir > 0 ? b.right - 10 : b.left - BRUTE.reach + 10;
    return new Phaser.Geom.Rectangle(x, b.top + 10, BRUTE.reach, b.height - 10);
  }

  override hit(_source: HitSource, time: number): boolean {
    if (!this.alive || this.mode === 'stagger') return false;
    if (this.mode === 'dormant') this.wake();
    this.hp -= 1;
    this.bar?.set(this.hp / BRUTE.hp);
    this.hitSpark();
    if (this.hp <= 0) {
      this.kill();
      return true;
    }
    // Stagger: knocked back a little (it's heavy), flashes, briefly untouchable.
    const scene = this.scene as GameScene;
    const away = scene.player.body.center.x > this.body.center.x ? -1 : 1;
    this.mode = 'stagger';
    this.modeUntil = time + BRUTE.staggerMs;
    this.visual.anims.stop();
    this.visual.setTexture(`brute-walk-${this.facing}-0`);
    this.scene.tweens.killTweensOf(this.visual);
    this.visual.setAngle(away * 8);
    this.setLook(0.9, 1.06);
    this.easeLook(1, 1, BRUTE.staggerMs);
    this.flash(90);
    if (this.groundAhead(away)) this.body.setVelocity(away * 130, -140);
    else this.body.setVelocityY(-140);
    if (this.hp <= BRUTE.hp / 2 && !this.enraged) this.enrage();
    return false;
  }

  /** Beaten: a slow topple, the bar fades, and the chest unlocks. */
  override kill(): void {
    if (!this.alive) return;
    const scene = this.scene as GameScene;
    this.alive = false;
    this.bar?.defeat();
    this.bar = undefined;
    scene.cameras.main.flash(220, 255, 240, 200);
    scene.cameras.main.shake(260, 0.01);
    scene.popText(this.body.center.x, this.body.top - 30, 'THE BRUTE FALLS!', '#ffe27a');
    this.visual.anims.stop();
    this.visual.clearTint();
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, -200);
    const away = scene.player.body.center.x > this.body.center.x ? -1 : 1;
    this.scene.tweens.add({ targets: this.visual, angle: away * 90, duration: 700, ease: 'Bounce.easeOut' });
    this.scene.tweens.add({
      targets: this.visual,
      alpha: 0,
      delay: 1300,
      duration: 600,
      onComplete: () => this.destroy(),
    });
    scene.time.delayedCall(500, () => scene.level.goal?.unlock());
  }

  /* -------------------------------------------------------------- brain */

  protected tick(time: number, delta: number): void {
    const scene = this.scene as GameScene;
    const hero = scene.player;
    const onGround = this.body.blocked.down || this.body.touching.down;
    const dx = hero.body.center.x - this.body.center.x;
    const dy = hero.body.bottom - this.body.bottom;

    switch (this.mode) {
      case 'dormant':
        this.body.setVelocityX(0);
        this.breathe(delta);
        if (!hero.dead && Math.abs(dx) < BRUTE.wakeTiles * GAME.TILE_SIZE && Math.abs(dy) < 160) this.wake();
        return;
      case 'stalk': {
        if (Math.abs(dx) > 10) this.face(dx > 0 ? 1 : -1);
        const gap = Math.abs(dx) - this.body.halfWidth - hero.body.halfWidth;
        if (!hero.dead && gap < BRUTE.swingRange && Math.abs(dy) < 90 && time >= this.nextSwingAt && onGround) {
          this.startWindup(time);
          return;
        }
        const speed = this.enraged ? BRUTE.enragedSpeed : BRUTE.walkSpeed;
        const go = !hero.dead && gap > 6 && this.groundAhead();
        const vx = this.body.velocity.x;
        const step = 300 * (delta / 1000);
        this.body.setVelocityX(vx + Phaser.Math.Clamp((go ? this.dir * speed : 0) - vx, -step, step));
        this.animateWalk(delta);
        return;
      }
      case 'windup':
        this.body.setVelocityX(0);
        // Glow brighter as the swing comes.
        if (time >= this.modeUntil) this.startSmash(time);
        return;
      case 'smash':
        this.body.setVelocityX(this.groundAhead() ? this.body.velocity.x * 0.85 : 0);
        if (time >= this.modeUntil) {
          this.mode = 'recover';
          this.modeUntil = time + BRUTE.recoverMs;
          this.visual.setTexture(`brute-walk-${this.facing}-0`);
          this.easeLook(1, 1, 220);
          this.scene.tweens.add({ targets: this.visual, angle: 0, duration: 300 });
        }
        return;
      case 'recover':
        this.body.setVelocityX(0);
        // Panting: a big slow heave.
        this.walkPhase += delta * 0.012;
        this.setLook(1 + Math.sin(this.walkPhase) * 0.025, 1 - Math.sin(this.walkPhase) * 0.04);
        if (time >= this.modeUntil) this.mode = 'stalk';
        return;
      case 'stagger':
        if (onGround) this.body.setVelocityX(this.body.velocity.x * 0.85);
        if (time >= this.modeUntil) {
          this.visual.setAngle(0);
          this.mode = 'stalk';
          this.nextSwingAt = Math.max(this.nextSwingAt, time + 450);
        }
        return;
    }
  }

  private wake(): void {
    if (this.mode !== 'dormant') return;
    const scene = this.scene as GameScene;
    this.mode = 'stalk';
    this.nextSwingAt = scene.time.now + 900;
    this.bar = new BossBar(scene, 'THE BRUTE · Vault Guard');
    scene.popText(this.body.center.x, this.body.top - 30, 'ROAR!', '#ff8a6a');
    scene.cameras.main.shake(300, 0.008);
    this.setLook(1.1, 0.92);
    this.easeLook(1, 1, 300);
  }

  private enrage(): void {
    this.enraged = true;
    const scene = this.scene as GameScene;
    scene.popText(this.body.center.x, this.body.top - 30, 'ENRAGED!', '#ff6a6a');
    this.visual.setTint(0xffb3a8);
    this.bar?.enrage();
  }

  private startWindup(time: number): void {
    this.mode = 'windup';
    const windup = this.enraged ? BRUTE.enragedWindupMs : BRUTE.windupMs;
    this.modeUntil = time + windup;
    this.nextSwingAt = time + windup + (this.enraged ? BRUTE.enragedCooldownMs : BRUTE.cooldownMs);
    this.body.setVelocityX(0);
    this.visual.anims.stop();
    this.visual.setTexture(`brute-walk-${this.facing}-1`);
    // Rear back with the club up: lean away, stretch tall, glow red.
    this.scene.tweens.killTweensOf(this.visual);
    this.scene.tweens.add({ targets: this.visual, angle: -this.dir * 10, duration: windup * 0.8, ease: 'Quad.easeOut' });
    this.easeLook(0.94, 1.08, windup * 0.8);
    this.visual.setTintFill(0xff5a4a);
    this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: windup,
      onUpdate: (tw) => {
        if (!this.visual.active || this.mode !== 'windup') return;
        // Pulse between the red tell and its normal colours.
        const on = Math.floor((tw.getValue() ?? 0) * 6) % 2 === 0;
        if (on) this.visual.setTintFill(0xff5a4a);
        else if (this.enraged) this.visual.setTint(0xffb3a8);
        else this.visual.clearTint();
      },
    });
  }

  private startSmash(time: number): void {
    const scene = this.scene as GameScene;
    this.mode = 'smash';
    this.modeUntil = time + BRUTE.smashMs;
    if (this.enraged) this.visual.setTint(0xffb3a8);
    else this.visual.clearTint();
    this.visual.setTexture(`brute-attack-${this.facing}-0`);
    this.scene.tweens.killTweensOf(this.visual);
    this.visual.setAngle(this.dir * 8);
    this.setLook(1.14, 0.9);
    this.easeLook(1, 1, BRUTE.smashMs + 120);
    if (this.groundAhead()) this.body.setVelocityX(this.dir * 220);
    scene.cameras.main.shake(140, 0.007);
  }

  private face(dir: -1 | 1): void {
    if (dir === this.dir) return;
    this.dir = dir;
    this.setLook(0.88, 1.03);
    this.easeLook(1, 1, 200);
  }

  /** Two-frame walk plus a heavy bob; frame rate follows speed. */
  private animateWalk(delta: number): void {
    const speed = Math.abs(this.body.velocity.x);
    if (speed < 10) {
      this.visual.anims.stop();
      this.visual.setTexture(`brute-walk-${this.facing}-0`);
      this.breathe(delta);
      return;
    }
    this.playOn(ANIM.bruteWalk(this.facing));
    this.visual.anims.timeScale = Phaser.Math.Clamp(speed / BRUTE.walkSpeed, 0.8, 1.6);
    this.walkPhase += delta * 0.008 * (speed / BRUTE.walkSpeed);
    const bob = Math.abs(Math.sin(this.walkPhase));
    this.setLook(1 + bob * 0.02, 1 - bob * 0.05);
    this.visual.setAngle(this.visual.angle + (this.dir * 3 - this.visual.angle) * 0.15);
  }

  private breathe(delta: number): void {
    this.walkPhase += delta * 0.003;
    this.setLook(1, 1 + Math.sin(this.walkPhase) * 0.02);
    this.visual.setAngle(this.visual.angle * 0.85);
  }

  /** A small shake when a foot lands, felt only when the hero is near. */
  private footstep(): void {
    if (!this.alive || this.mode !== 'stalk') return;
    const scene = this.scene as GameScene;
    if (Math.abs(scene.player.body.center.x - this.body.center.x) < 6 * GAME.TILE_SIZE) {
      scene.cameras.main.shake(50, 0.0018);
    }
  }
}

/** Screen-space boss health bar: name, four segments, a trailing "damage" fill. */
class BossBar {
  private readonly box: Phaser.GameObjects.Container;
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly trail: Phaser.GameObjects.Rectangle;
  private readonly width = 420;

  constructor(private scene: Phaser.Scene, name: string) {
    const w = this.width;
    const y = 104;
    const bg = scene.add.rectangle(0, 0, w + 8, 26, 0x1a0f22).setStrokeStyle(2, 0xe0a040);
    this.trail = scene.add.rectangle(-w / 2, 0, w, 16, 0xffe9a8).setOrigin(0, 0.5);
    this.fill = scene.add.rectangle(-w / 2, 0, w, 16, 0xd8343a).setOrigin(0, 0.5);
    const ticks = [1, 2, 3].map((i) => scene.add.rectangle(-w / 2 + (w * i) / BRUTE.hp, 0, 2, 16, 0x1a0f22));
    const label = scene.add
      .text(0, -26, name, {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#ffe9c4',
        stroke: '#1a0f22',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0.5);
    this.box = scene.add
      .container(GAME.WIDTH / 2, y, [bg, this.trail, this.fill, ...ticks, label])
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setAlpha(0);
    this.box.y = y - 30;
    scene.tweens.add({ targets: this.box, alpha: 1, y, duration: 400, ease: 'Back.easeOut' });
  }

  /** `ratio` 0..1. The red drops at once; the pale trail catches up. */
  set(ratio: number): void {
    const w = this.width * Math.max(0, ratio);
    this.fill.width = w;
    this.scene.tweens.add({ targets: this.trail, width: w, delay: 250, duration: 400 });
    this.scene.tweens.add({ targets: this.box, x: this.box.x + 6, duration: 40, yoyo: true, repeat: 2 });
  }

  enrage(): void {
    this.fill.setFillStyle(0xff4a1a);
  }

  defeat(): void {
    this.scene.tweens.add({
      targets: this.box,
      alpha: 0,
      y: this.box.y - 30,
      delay: 600,
      duration: 500,
      onComplete: () => this.box.destroy(),
    });
  }
}
