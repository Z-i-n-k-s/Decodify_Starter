import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { ART } from '@/content/assets';
import { createBackground } from '@/core/background';
import { WORLDS, allLevels } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import { ART_SCALE, paintBackdrop } from '@/ui/menuArt';
import type { LevelDef } from '@/types';

/** Card art is 349×296; drawn at this scale. Positions below are in card-art pixels. */
const CARD_SCALE = 0.68;
const CARD_W = 349 * CARD_SCALE;
const CARD_GAP = 22;
const CARD_Y = 318;
/** How far the selected card lifts. */
const LIFT = 8;

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Image;
  button: Phaser.GameObjects.Image;
  locked: boolean;
  homeX: number;
  homeY: number;
}

/** Card-art pixel (relative to the card centre) to screen pixels. */
const u = (value: number): number => value * CARD_SCALE;

/**
 * Level select: a painted sunset with the hero and two foes, a hanging sign,
 * and one wooden card per level (thumbnail, best run, PLAY or LOCKED).
 * Progression is read from the save file.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  /**
   * What the current mouse press started on. A click only counts when press
   * and release land on the same thing, so the release of a click from the
   * previous screen (e.g. "Quit to level select") can't start a level.
   */
  private pressed: number | 'judge' | null = null;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data?: { notice?: string }): void {
    this.cards = [];
    this.pressed = null;
    this.input.on('pointerup', () => {
      // Runs after the object handlers: forget the press either way.
      this.time.delayedCall(0, () => (this.pressed = null));
    });
    if (!paintBackdrop(this, ART.menu.selectBg)) createBackground(this, resolveTheme('island'), GAME.WIDTH);

    this.drawSign();

    const levels = allLevels();
    const total = levels.length * CARD_W + (levels.length - 1) * CARD_GAP;
    levels.forEach((level, i) => {
      const x = GAME.WIDTH / 2 - total / 2 + CARD_W / 2 + i * (CARD_W + CARD_GAP);
      this.createCard(level, i, x);
    });

    this.drawHints();
    this.drawJudgeButton(data?.notice);

    // Open on the furthest unlocked level.
    const lastOpen = this.cards.reduce((best, card, i) => (card.locked ? best : i), 0);
    this.select(lastOpen, true);

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-A', () => this.move(-1));
    this.input.keyboard?.on('keydown-D', () => this.move(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-U', () => this.toggleUnlockAll());
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
  }

  /** Hanging "Choose a Level" sign and its ribbon, with a gentle sway. */
  private drawSign(): void {
    const cx = GAME.WIDTH / 2;
    if (this.textures.exists(ART.menu.banner)) {
      const banner = this.add.image(cx, -4, ART.menu.banner).setOrigin(0.5, 0).setScale(ART_SCALE);
      this.tweens.add({ targets: banner, angle: { from: -0.8, to: 0.8 }, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else {
      this.add
        .text(cx, 70, 'Choose a Level', {
          fontFamily: GAME.FONT,
          fontSize: '42px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#1b2430',
          strokeThickness: 8,
        })
        .setOrigin(0.5);
    }
    if (this.textures.exists(ART.menu.ribbon)) {
      this.add.image(cx, 172, ART.menu.ribbon).setScale(ART_SCALE);
    } else {
      this.add
        .text(cx, 172, 'Beat a level to unlock the next one.', { fontFamily: GAME.FONT, fontSize: '16px', color: '#fff6e0' })
        .setOrigin(0.5);
    }
  }

  /**
   * Judge switch, top right: unlocks every level (U), and locks them back to
   * the player's real progress on the next press.
   */
  private drawJudgeButton(notice?: string): void {
    const on = save.allUnlocked;
    const label = this.add
      .text(0, 0, on ? 'U   Lock levels again' : 'U   Unlock all levels', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#fff6e0',
      })
      .setOrigin(0.5);
    const fill = on ? 0x9b2c2c : 0x2f7d3a;
    const bg = this.add
      .rectangle(0, 0, label.width + 36, 34, fill, 0.95)
      .setStrokeStyle(3, 0xd9a441, 1);
    const button = this.add.container(GAME.WIDTH - 24 - bg.width / 2, 30, [bg, label]).setDepth(5);
    button.setSize(bg.width, bg.height).setInteractive({ useHandCursor: true });
    button.on('pointerover', () => bg.setFillStyle(on ? 0xb83a3a : 0x3a9a48, 1));
    button.on('pointerout', () => bg.setFillStyle(fill, 0.95));
    button.on('pointerdown', () => (this.pressed = 'judge'));
    button.on('pointerup', () => {
      if (this.pressed === 'judge') this.toggleUnlockAll();
    });

    if (!notice) return;
    const text = this.add
      .text(GAME.WIDTH - 24, 58, notice, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fff6e0',
        stroke: '#24160d',
        strokeThickness: 4,
      })
      .setOrigin(1, 0)
      .setDepth(5);
    this.tweens.add({ targets: text, alpha: 0, delay: 1600, duration: 500, onComplete: () => text.destroy() });
  }

  private toggleUnlockAll(): void {
    const on = save.toggleAllUnlocked(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
    this.scene.restart({ notice: on ? 'All levels unlocked' : 'Levels locked again' });
  }

  private drawHints(): void {
    const label = this.add
      .text(0, 0, '← →  select     ENTER  play     1-4  quick play     U  unlock / lock all     ESC  back', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fff2d0',
      })
      .setOrigin(0.5);
    const pill = this.add.rectangle(0, 0, label.width + 40, 28, 0x24160d, 0.82).setStrokeStyle(2, 0xd9a441, 0.8);
    this.add.container(GAME.WIDTH / 2, GAME.HEIGHT - 24, [pill, label]);
  }

  private createCard(level: LevelDef, index: number, x: number): void {
    const unlocked = save.isUnlocked(level.id);
    const best = save.bestFor(level.id);
    const parts: Phaser.GameObjects.GameObject[] = [];

    const frame = this.add.image(0, 0, unlocked ? ART.menu.card : ART.menu.cardLocked).setScale(CARD_SCALE);
    parts.push(frame);

    parts.push(
      this.add
        .text(0, u(-122), `—  ${level.id}  —`, {
          fontFamily: GAME.FONT,
          fontSize: '15px',
          fontStyle: 'bold',
          color: unlocked ? '#f5c542' : '#a08a5a',
        })
        .setOrigin(0.5),
    );

    parts.push(
      this.add
        .text(0, u(-86), level.name, {
          fontFamily: GAME.FONT,
          fontSize: '20px',
          fontStyle: 'bold',
          color: unlocked ? '#ffffff' : '#9a93a8',
          align: 'center',
        })
        .setOrigin(0.5)
        .setShadow(0, 2, '#00000088', 2),
    );

    const thumbKey = ART.menu.thumbs[index];
    if (thumbKey && this.textures.exists(thumbKey)) {
      const thumb = this.add.image(0, u(-16), thumbKey);
      thumb.setScale(u(322) / thumb.width);
      if (!unlocked) thumb.setTint(0x55506a);
      parts.push(thumb);
    }

    const statsText = best ? `Best: ${best.coins} coins    ${best.score} pts` : 'Not played yet';
    const stats = this.add
      .text(0, u(50), statsText, { fontFamily: GAME.FONT, fontSize: '13px', fontStyle: 'bold', color: '#efe6ff' })
      .setOrigin(0.5);
    parts.push(stats);
    if (best && this.textures.exists(ART.menu.coin)) {
      // Coin icon in front of the text, the pair centred together.
      stats.setX(9);
      parts.push(this.add.image(9 - stats.width / 2 - 11, u(50), ART.menu.coin).setScale(0.55));
    }

    const button = this.add.image(0, u(97), unlocked ? ART.menu.play : ART.menu.locked).setScale(CARD_SCALE);
    parts.push(button);

    const container = this.add.container(x, CARD_Y, parts);
    container.setSize(u(349), u(296));
    container.setInteractive({ useHandCursor: true });

    container.on('pointerover', () => this.select(index));
    container.on('pointerdown', () => {
      this.pressed = index;
      if (unlocked) button.setTexture(ART.menu.playPressed);
    });
    container.on('pointerup', () => {
      if (this.pressed !== index) return;
      this.select(index);
      this.startSelected();
    });
    container.on('pointerout', () => {
      if (unlocked) button.setTexture(index === this.selected ? ART.menu.playHover : ART.menu.play);
    });

    this.cards.push({ level, container, frame, button, locked: !unlocked, homeX: x, homeY: CARD_Y });
  }

  private select(index: number, instant = false): void {
    if (this.cards.length === 0) return;
    const next = (index + this.cards.length) % this.cards.length;
    if (next === this.selected && !instant) return;
    this.selected = next;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      const frameKey = active ? ART.menu.cardSelected : card.locked ? ART.menu.cardLocked : ART.menu.card;
      card.frame.setTexture(frameKey);
      if (!card.locked) card.button.setTexture(active ? ART.menu.playHover : ART.menu.play);
      card.container.setDepth(active ? 2 : 1);
      this.tweens.killTweensOf(card.container);
      card.container.setX(card.homeX);
      const y = card.homeY - (active ? LIFT : 0);
      if (instant) card.container.setY(y);
      else this.tweens.add({ targets: card.container, y, duration: 160, ease: 'Back.easeOut' });
    });
  }

  private move(delta: number): void {
    this.select(this.selected + delta);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      this.tweens.add({
        targets: card.container,
        x: card.homeX + 6,
        duration: 50,
        yoyo: true,
        repeat: 3,
        onComplete: () => card.container.setX(card.homeX),
      });
      return;
    }

    gameState.startRun(card.level.id);
    // The first level opens with the story pictures (skippable).
    if (card.level.id === allLevels()[0]?.id) {
      this.scene.start(SCENES.STORY, { levelId: card.level.id });
      return;
    }
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }
}
