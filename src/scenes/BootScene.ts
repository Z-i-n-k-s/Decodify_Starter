import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { createGameTextures } from '@/core/textures';
import { ANIM, ART, loadGameAssets } from '@/content/assets';
import { PLAYER_SPEC } from '@/content/player';
import { audio } from '@/systems/Audio';
import { SoundToggle } from '@/ui/SoundToggle';
import { save } from '@/systems/SaveManager';
import { allLevels } from '@/levels/worlds';
import { art, paintBackdrop } from '@/ui/menuArt';

/**
 * Boot: build the generated art and restore tuning, then move on.
 * Nothing is drawn here — this scene exists so the rest of the game can assume
 * textures already exist. Animations are registered at the end of preload, so
 * custom spritesheets have loaded by then.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: loads every file listed in `src/content/assets.ts` behind a
 * progress bar, then registers animations (they need the frames to exist).
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;
    this.cameras.main.setBackgroundColor(0x1d2b3a);
    this.add
      .text(cx, cy - 46, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#ffe9b0',
      })
      .setOrigin(0.5);
    this.add.rectangle(cx, cy + 10, 420, 18, 0x0b1220).setStrokeStyle(2, 0xffe9b0);
    const bar = this.add.rectangle(cx - 206, cy + 10, 0, 10, 0xffd166).setOrigin(0, 0.5);
    this.load.on('progress', (value: number) => bar.setSize(412 * value, 10));
    // A missing file should never stop the game from booting.
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      console.warn(`[Decodify] could not load ${file.key} (${String(file.url)})`);
    });

    loadGameAssets(this);
  }

  create(): void {
    registerAnimations(this);
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private notice?: Phaser.GameObjects.Container;
  private noticeTimer?: Phaser.Time.TimerEvent;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    this.resetArmed = false;
    this.notice = undefined;
    this.noticeTimer = undefined;

    // The painting carries the logo, the prompt and the controls strip.
    if (!paintBackdrop(this, ART.menu.title)) this.drawFallback();
    else {
      this.animatePrompt();
      this.bounceHero();
    }

    this.input.keyboard?.on('keydown-ENTER', () => this.play());
    this.input.keyboard?.on('keydown-SPACE', () => this.play());
    this.input.once('pointerdown', () => this.play());
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());
    this.input.keyboard?.on('keydown-U', () => {
      const on = save.toggleAllUnlocked(allLevels().map((l) => l.id));
      this.resetArmed = false;
      this.showNotice(on ? 'All levels unlocked  (U again to lock)' : 'Levels locked again', on ? '#b7f0c8' : '#ffd9a0', 1800);
    });
    audio.bindMuteKey(this);
    new SoundToggle(this, GAME.WIDTH - 40, 40);
  }

  /**
   * The live hero, standing where the painting's hero was: idle animation on
   * the ground, then a hop (jump frame up, fall frame down) with a squash on
   * landing, on a loop.
   */
  private bounceHero(): void {
    const scale = 2.33;
    // Feet and body centre of the hero in the painting (1672-wide pixels).
    const groundY = art(525);
    // The frame's visible body sits 13 px right of the frame centre.
    const x = art(872) - 13 * scale;
    const hero = this.add.sprite(x, groundY, PLAYER_SPEC.texture).setOrigin(0.5, 1).setScale(scale);
    hero.play(ANIM.hero('idle', 'right'));

    const hop = (): void => {
      hero.play(ANIM.hero('jump', 'right'));
      this.tweens.add({
        targets: hero,
        y: groundY - 34,
        duration: 330,
        ease: 'Quad.easeOut',
        onComplete: () => {
          hero.play(ANIM.hero('fall', 'right'));
          this.tweens.add({
            targets: hero,
            y: groundY,
            duration: 300,
            ease: 'Quad.easeIn',
            onComplete: land,
          });
        },
      });
    };
    const land = (): void => {
      hero.play(ANIM.hero('idle', 'right'));
      this.tweens.add({
        targets: hero,
        scaleX: scale * 1.1,
        scaleY: scale * 0.88,
        duration: 90,
        yoyo: true,
        ease: 'Quad.easeOut',
        onComplete: () => this.time.delayedCall(650, hop),
      });
    };
    this.time.delayedCall(500, hop);
  }

  /** Soft pulse over the painted "Press ENTER" plank, plus drifting sparkles. */
  private animatePrompt(): void {
    const box = { x: 548, y: 588, w: 574, h: 74 };
    const glow = this.add.graphics({ x: art(box.x + box.w / 2), y: art(box.y + box.h / 2) });
    glow.fillStyle(0xfff2c0, 1);
    glow.fillRoundedRect(-art(box.w) / 2, -art(box.h) / 2, art(box.w), art(box.h), 12);
    glow.setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    this.tweens.add({ targets: glow, alpha: 0.14, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const sparkle = (): void => {
      const x = Phaser.Math.Between(art(560), art(1110));
      const y = Phaser.Math.Between(art(590), art(660));
      const dot = this.add.star(x, y, 4, 1.5, 5, 0xfff6c8).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      this.tweens.add({
        targets: dot,
        alpha: { from: 0, to: 0.9 },
        scale: { from: 0.4, to: 1.1 },
        angle: 90,
        duration: 420,
        yoyo: true,
        onComplete: () => dot.destroy(),
      });
    };
    this.time.addEvent({ delay: 380, loop: true, callback: sparkle });
  }

  /** Used only if the title painting failed to load. */
  private drawFallback(): void {
    createBackground(this, resolveTheme('island'), GAME.WIDTH);
    const centerX = GAME.WIDTH / 2;
    this.add
      .text(centerX, 150, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '72px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 10,
      })
      .setOrigin(0.5);
    const hero = this.add.sprite(centerX, 430, PLAYER_SPEC.texture).setOrigin(0.5, 1).setScale(2.5);
    hero.play(ANIM.hero('idle', 'right'));
    this.add
      .text(centerX, 492, 'Press ENTER or tap to play', { fontFamily: GAME.FONT, fontSize: '24px', color: '#ffd166' })
      .setOrigin(0.5);
    this.add
      .text(centerX, 548, 'A / D or ← →  move    SPACE  jump    ESC  pause    M  mute    U  unlock all', {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: '#dbe7ff',
      })
      .setOrigin(0.5);
  }

  private play(): void {
    audio.startMusic(this);
    this.scene.start(SCENES.LEVEL_SELECT);
  }

  /** Message pill laid over the painted footer line. */
  /** Show a message for `ms` milliseconds (it replaces any message already up). */
  private showNotice(text: string, color: string, ms: number): void {
    this.notice?.destroy();
    this.noticeTimer?.remove();
    this.noticeTimer = this.time.delayedCall(ms, () => {
      this.notice?.destroy();
      this.notice = undefined;
      this.resetArmed = false;
    });
    const label = this.add
      .text(0, 0, text, { fontFamily: GAME.FONT, fontSize: '16px', fontStyle: 'bold', color })
      .setOrigin(0.5);
    const bg = this.add
      .rectangle(0, 0, label.width + 60, 28, 0x24160d, 0.96)
      .setStrokeStyle(2, 0xd9a441, 0.9);
    this.notice = this.add.container(GAME.WIDTH / 2, art(892), [bg, label]);
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.showNotice('Press R again to erase saved progress', '#ffb4b4', 2500);
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.showNotice('Progress erased.', '#b7f0c8', 1800);
  }
}
