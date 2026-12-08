import Phaser from 'phaser';
import { DEPTH, GAME, LIVES, SCENES } from '@/config/game';
import { ANIM, ART } from '@/content/assets';
import { bus } from '@/core/EventBus';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { SoundToggle } from '@/ui/SoundToggle';
import { TouchControls } from '@/ui/TouchControls';
import { BANTER_LEVEL_ID } from '@/ai/banter';
import { banterMode, type BanterMode } from '@/systems/BanterSystem';

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private coinIcon!: Phaser.GameObjects.Sprite;
  private hearts: Phaser.GameObjects.Image[] = [];
  private toast!: Phaser.GameObjects.Text;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    // Hearts, top-left: one slot per possible life, filled ones opaque.
    this.hearts = [];
    for (let i = 0; i < LIVES.MAX; i++) {
      const heart = this.add
        .image(34 + i * 44, 34, ART.heart)
        .setDisplaySize(36, 36)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud);
      this.hearts.push(heart);
    }

    const label = {
      fontFamily: GAME.FONT,
      fontSize: '26px',
      fontStyle: 'bold',
      color: '#fff6e0',
      stroke: '#3a2416',
      strokeThickness: 6,
    };

    this.scoreText = this.add
      .text(34 + LIVES.MAX * 44 + 18, 34, '', label)
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    // Coin counter, top-right next to the pause button.
    this.coinIcon = this.add
      .sprite(GAME.WIDTH - 236, 34, `${ANIM.coinGold}-0`)
      .setScale(1.4)
      .setDepth(DEPTH.hud);
    if (this.anims.exists(ANIM.coinGold)) this.coinIcon.play(ANIM.coinGold);
    this.coinsText = this.add
      .text(GAME.WIDTH - 214, 34, '', label)
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 18, level?.name ?? '', { ...label, fontSize: '20px', strokeThickness: 5 })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 34, 34, '❚❚', { ...label, fontSize: '22px' })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    new SoundToggle(this, GAME.WIDTH - 86, 34);

    this.toast = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 110, '', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: '#fff6e0',
        backgroundColor: '#3a2416dd',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 620 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();

    // Level 4: show judges at a glance whether the crew lines come from the AI.
    if (this.levelId === BANTER_LEVEL_ID) {
      const tag = this.add
        .text(GAME.WIDTH / 2, 50, '', {
          fontFamily: GAME.FONT,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#fff6e0',
          backgroundColor: '#3a2416cc',
          padding: { x: 10, y: 4 },
        })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH.hud);
      const show = (mode: BanterMode) => {
        const label = { ai: 'AI  🟢', loading: 'asking AI…  🟡', classic: 'Classic  ⚪' }[mode];
        tag.setText(`Crew voices: ${label}`);
      };
      show(banterMode());
      this.unsubscribers.push(bus.on('banter:mode', ({ mode }) => show(mode)));
    }

    this.unsubscribers.push(
      bus.on('coins:changed', () => {
        this.refreshStats();
        this.pulse(this.coinsText);
        this.pulse(this.coinIcon);
      }),
      bus.on('score:changed', () => {
        this.refreshStats();
        this.pulse(this.scoreText);
      }),
      bus.on('lives:changed', ({ lives, delta }) => this.onLivesChanged(lives, delta)),
      bus.on('toast', ({ text }) => this.showToast(text)),
    );

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  private refreshStats(): void {
    this.coinsText.setText(`× ${gameState.coins}`);
    this.scoreText.setText(`SCORE : ${gameState.score}`);
    this.hearts.forEach((heart, i) => {
      const full = i < gameState.lives;
      heart.setAlpha(full ? 1 : 0.22).setTint(full ? 0xffffff : 0x2a1a1a);
      // Slots above the starting count only appear once they are earned.
      heart.setVisible(full || i < LIVES.START);
    });
  }

  /** A heart pops out when lost, bounces in when gained. */
  private onLivesChanged(lives: number, delta: number): void {
    if (delta < 0) {
      const lost = this.hearts[lives];
      if (lost) {
        const ghost = this.add
          .image(lost.x, lost.y, ART.heart)
          .setDisplaySize(36, 36)
          .setDepth(DEPTH.hud + 1);
        this.tweens.add({
          targets: ghost,
          y: lost.y + 40,
          angle: 35,
          alpha: 0,
          scale: ghost.scale * 1.4,
          duration: 520,
          ease: 'Quad.easeIn',
          onComplete: () => ghost.destroy(),
        });
      }
      this.cameras.main.flash(140, 255, 60, 60, false);
      this.cameras.main.shake(120, 0.006);
    }
    this.refreshStats();
    if (delta > 0) {
      const gained = this.hearts[lives - 1];
      if (gained) {
        const base = gained.scale;
        gained.setScale(base * 0.2);
        this.tweens.add({ targets: gained, scale: base, duration: 380, ease: 'Back.easeOut' });
      }
    }
  }

  private pulse(target: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject): void {
    const t = target as unknown as Phaser.GameObjects.Text;
    this.tweens.killTweensOf(t);
    const base = t.getData('baseScale') ?? t.scaleX;
    t.setData('baseScale', base);
    t.setScale(base * 1.25);
    this.tweens.add({ targets: t, scale: base, duration: 220, ease: 'Back.easeOut' });
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.time.delayedCall(4200, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
