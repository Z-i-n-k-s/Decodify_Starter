import Phaser from 'phaser';
import { ART } from '@/content/assets';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { allLevels, getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import { art, paintBackdrop, paintedButton } from '@/ui/menuArt';
import type { RunResult } from '@/types';

/** End-of-level / game-over screen. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;

  constructor() {
    super(SCENES.RESULT);
  }

  /** The win and game-over paintings load only when first needed. */
  preload(): void {
    if (!this.textures.exists(ART.menu.win)) this.load.image(ART.menu.win, 'game/menu/win.webp');
    if (!this.textures.exists(ART.menu.gameOver)) this.load.image(ART.menu.gameOver, 'game/menu/gameover.webp');
  }

  create(data: RunResult): void {
    this.result = data;
    const complete = data.outcome === 'complete';
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);

    // Treasure found (last level) or out of lives: full-screen paintings.
    const painting = complete ? (next ? null : ART.menu.win) : ART.menu.gameOver;
    if (painting && paintBackdrop(this, painting)) {
      this.createPainted(complete, data);
      return;
    }

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, complete ? 0x10251c : 0x26141a, 0.92)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    this.add
      .text(GAME.WIDTH / 2, 118, complete ? 'LEVEL COMPLETE' : 'GAME OVER', {
        fontFamily: GAME.FONT,
        fontSize: '54px',
        fontStyle: 'bold',
        color: complete ? '#b7f0c8' : '#ffb4b4',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 172, level?.name ?? data.levelId, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const lines = complete
      ? [
          `Coins collected   ${data.coins}`,
          `Score             ${data.score}`,
          `Lives remaining   ${data.lives}`,
        ]
      : [`Coins collected   ${data.coins}`, `Score             ${data.score}`];

    this.add
      .text(GAME.WIDTH / 2, 236, lines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '17px',
        color: '#dbe7ff',
        align: 'center',
        lineSpacing: 8,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    if (complete && best) {
      this.add
        .text(
          GAME.WIDTH / 2,
          316,
          `best on this level   ${best.coins} coins  ·  ${best.score} pts`,
          {
            fontFamily: GAME.MONO,
            fontSize: '13px',
            color: '#9fb4cc',
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (complete && next) {
      new Button(this, GAME.WIDTH / 2, 392, `Next: ${next.name}`, {
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, GAME.WIDTH / 2, 452, 'Retry this level', { onClick: () => this.retry() });
    } else {
      new Button(this, GAME.WIDTH / 2, 392, complete ? 'Back to level select' : 'Try again', {
        primary: !complete,
        onClick: () => (complete ? this.toSelect() : this.retry()),
      });
      new Button(this, GAME.WIDTH / 2, 452, 'Level select', { onClick: () => this.toSelect() });
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 26,
        complete && next
          ? 'ENTER  next      R  retry      ESC  level select'
          : 'ENTER / ESC  level select      R  retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (complete && next) this.startNext(next.id);
      else this.toSelect();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect());
    this.input.keyboard?.on('keydown-R', () => this.retry());
  }

  /** Win / game-over screen: the buttons are painted, we add hotspots. */
  private createPainted(won: boolean, data: RunResult): void {
    const primaryRect = won ? { x: 505, y: 688, w: 660, h: 112 } : { x: 520, y: 660, w: 630, h: 125 };
    const menuRect = won ? { x: 650, y: 822, w: 365, h: 66 } : { x: 635, y: 808, w: 400, h: 74 };
    const primaryAction = (): void => (won ? this.playAgain() : this.retry());

    const primary = paintedButton(this, primaryRect, primaryAction);
    paintedButton(this, menuRect, () => this.toMenu());
    // Keyboard focus starts on the big button; a slow pulse shows it.
    primary.glow.setAlpha(0);
    this.tweens.add({ targets: primary.glow, alpha: 0.12, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const stats = won
      ? `Score ${data.score}   ·   Coins ${data.coins}   ·   Lives ${data.lives}`
      : `Score ${data.score}   ·   Coins ${data.coins}`;
    const label = this.add
      .text(0, 0, stats, { fontFamily: GAME.FONT, fontSize: '15px', fontStyle: 'bold', color: '#ffe9b0' })
      .setOrigin(0.5);
    const pill = this.add.rectangle(0, 0, label.width + 44, 26, 0x24160d, 0.9).setStrokeStyle(2, 0xd9a441, 0.9);
    this.add.container(GAME.WIDTH / 2, won ? art(918) : art(910), [pill, label]).setDepth(DEPTH.overlay);

    if (won) {
      this.time.addEvent({ delay: 260, loop: true, callback: () => this.confetti() });
    }

    this.input.keyboard?.on('keydown-ENTER', primaryAction);
    this.input.keyboard?.on('keydown-SPACE', primaryAction);
    this.input.keyboard?.on('keydown-ESC', () => this.toMenu());
    this.input.keyboard?.on('keydown-R', () => this.retry());
  }

  /** A falling paper scrap, for the win screen. */
  private confetti(): void {
    const colors = [0xffd166, 0xff6b6b, 0x4fc3f7, 0x7ee787, 0xf78fb3];
    const x = Phaser.Math.Between(40, GAME.WIDTH - 40);
    const bit = this.add
      .rectangle(x, -10, 6, 10, Phaser.Utils.Array.GetRandom(colors))
      .setAngle(Phaser.Math.Between(0, 180))
      .setDepth(DEPTH.overlay);
    this.tweens.add({
      targets: bit,
      y: GAME.HEIGHT * Phaser.Math.FloatBetween(0.45, 0.8),
      x: x + Phaser.Math.Between(-60, 60),
      angle: bit.angle + Phaser.Math.Between(180, 540),
      alpha: { from: 1, to: 0 },
      duration: Phaser.Math.Between(2200, 3400),
      ease: 'Sine.easeIn',
      onComplete: () => bit.destroy(),
    });
  }

  /** Start the whole voyage over (with the intro story, which can be skipped). */
  private playAgain(): void {
    const first = allLevels()[0];
    if (!first) return this.toMenu();
    gameState.startRun(first.id);
    this.scene.start(SCENES.STORY, { levelId: first.id });
  }

  private toMenu(): void {
    gameState.reset();
    this.scene.start(SCENES.TITLE);
  }

  private startNext(levelId: string): void {
    gameState.startLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private toSelect(): void {
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT);
  }
}
