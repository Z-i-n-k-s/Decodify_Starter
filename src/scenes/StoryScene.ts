import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { audio } from '@/systems/Audio';
import { SoundToggle } from '@/ui/SoundToggle';

interface Slide {
  key: string;
  file: string;
}

const slides = (prefix: string, dir: string, count: number): Slide[] =>
  Array.from({ length: count }, (_, i) => ({ key: `${prefix}-${i + 1}`, file: `${dir}/${i + 1}.webp` }));

/**
 * Story pictures, keyed by the level they lead into:
 *  - `1-1`: the opening tale, before the first level
 *  - `1-2`: after Level 1 (the map piece found, the sail across the sea)
 *  - `1-3`: after Level 2 (on to the broken ship)
 */
const STORIES: Record<string, Slide[]> = {
  '1-1': slides('story', 'game/story', 8),
  '1-2': slides('story2', 'game/story/level2', 3),
  '1-3': slides('story3', 'game/story/level3', 3),
  '1-4': slides('story4', 'game/story/level4', 6),
};

/** Does a story play before `levelId`? */
export function hasStory(levelId: string | undefined): boolean {
  return !!levelId && levelId in STORIES;
}

/** The story scenes' own music (the game music pauses meanwhile). */
const STORY_MUSIC = { key: 'music-story', file: 'game/sound/story.mp3' };

export interface StorySceneData {
  /** The level to start when the story ends (also picks the story). */
  levelId: string;
}

/**
 * A story told between levels: full-screen pictures, one at a time.
 * NEXT (or Enter / Space / →) moves on; on the last picture the button turns
 * into PLAY, which starts the level. SKIP (or Esc) jumps straight in.
 *
 * It has its own music. The game music is paused while it plays and comes
 * back when the level starts.
 *
 * Its files load here, not in the main preloader, so the first boot stays
 * quick. A missing picture is skipped instead of crashing.
 */
export class StoryScene extends Phaser.Scene {
  private levelId = '1-1';
  private index = 0;
  private slides: string[] = [];
  private current?: Phaser.GameObjects.Image;
  private button!: Phaser.GameObjects.Container;
  private buttonLabel!: Phaser.GameObjects.Text;
  private dots: Phaser.GameObjects.Arc[] = [];
  private leaving = false;
  private busy = false;

  constructor() {
    super(SCENES.STORY);
  }

  init(data: StorySceneData): void {
    this.levelId = data?.levelId ?? '1-1';
    this.index = 0;
    this.leaving = false;
    this.busy = false;
    this.dots = [];
  }

  preload(): void {
    const { WIDTH, HEIGHT } = GAME;
    this.cameras.main.setBackgroundColor(0x120c1a);
    const label = this.add
      .text(WIDTH / 2, HEIGHT / 2, 'Loading the tale…', { fontFamily: 'monospace', fontSize: '24px', color: '#ffe9c4' })
      .setOrigin(0.5);
    this.load.on('progress', (p: number) => label.setText(`Loading the tale… ${Math.round(p * 100)}%`));
    this.load.once('complete', () => label.destroy());
    for (const s of STORIES[this.levelId] ?? []) if (!this.textures.exists(s.key)) this.load.image(s.key, s.file);
    if (!this.cache.audio.exists(STORY_MUSIC.key)) this.load.audio(STORY_MUSIC.key, STORY_MUSIC.file);
  }

  create(): void {
    const { WIDTH, HEIGHT } = GAME;
    this.slides = (STORIES[this.levelId] ?? []).map((s) => s.key).filter((k) => this.textures.exists(k));
    if (this.slides.length === 0) {
      this.startLevel();
      return;
    }

    audio.startStoryMusic(this, STORY_MUSIC.key);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => audio.stopStoryMusic(this));

    // Bottom shade so the controls read on any picture.
    const shade = this.add.graphics().setDepth(5);
    shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.55, 0.55);
    shade.fillRect(0, HEIGHT - 120, WIDTH, 120);

    // Progress dots.
    const gap = 22;
    const startX = WIDTH / 2 - ((this.slides.length - 1) * gap) / 2;
    this.dots = this.slides.map((_, i) =>
      this.add.circle(startX + i * gap, HEIGHT - 44, 6, 0xffe9c4, 0.35).setDepth(6),
    );

    this.button = this.makeButton(WIDTH - 150, HEIGHT - 52, 'NEXT  ▶', () => this.next());
    this.buttonLabel = this.button.getAt(1) as Phaser.GameObjects.Text;
    this.makeButton(WIDTH - 230, 40, 'SKIP', () => this.startLevel(), true);
    new SoundToggle(this, WIDTH - 40, 40).setDepth(10);

    this.input.keyboard?.on('keydown-ENTER', () => this.next());
    this.input.keyboard?.on('keydown-SPACE', () => this.next());
    this.input.keyboard?.on('keydown-RIGHT', () => this.next());
    this.input.keyboard?.on('keydown-ESC', () => this.startLevel());
    audio.bindMuteKey(this);

    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.show(0);
  }

  /** Cross-fade to slide `i`, with a slow push-in so a still picture feels alive. */
  private show(i: number): void {
    const { WIDTH, HEIGHT } = GAME;
    const key = this.slides[i]!;
    const img = this.add.image(WIDTH / 2, HEIGHT / 2, key).setDepth(1).setAlpha(0);
    // Cover the screen (the art is 16:9 like the game).
    const cover = Math.max(WIDTH / img.width, HEIGHT / img.height);
    img.setScale(cover);
    this.tweens.add({ targets: img, alpha: 1, duration: 450, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: img, scale: cover * 1.05, duration: 9000, ease: 'Sine.easeInOut' });

    const old = this.current;
    if (old) {
      this.tweens.add({ targets: old, alpha: 0, duration: 450, onComplete: () => old.destroy() });
    }
    this.current = img;
    this.index = i;

    this.dots.forEach((d, n) => {
      d.setFillStyle(0xffe9c4, n === i ? 1 : 0.35);
      d.setRadius(n === i ? 7 : 6);
    });

    const last = i === this.slides.length - 1;
    this.buttonLabel.setText(last ? 'PLAY  ▶' : 'NEXT  ▶');
    this.tweens.killTweensOf(this.button);
    this.button.setScale(1);
    if (last) {
      // The last picture: the button pulses to say "go".
      (this.button.getAt(0) as Phaser.GameObjects.Rectangle).setFillStyle(0x2f9a5a);
      this.tweens.add({ targets: this.button, scale: 1.08, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    this.busy = true;
    this.time.delayedCall(250, () => (this.busy = false));
  }

  private next(): void {
    if (this.leaving || this.busy || this.slides.length === 0) return;
    if (this.index >= this.slides.length - 1) {
      this.startLevel();
      return;
    }
    this.show(this.index + 1);
  }

  private startLevel(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(350, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      audio.stopStoryMusic(this);
      this.scene.start(SCENES.GAME, { levelId: this.levelId });
    });
  }

  private makeButton(x: number, y: number, text: string, onClick: () => void, small = false): Phaser.GameObjects.Container {
    const w = small ? 120 : 200;
    const h = small ? 40 : 56;
    const bg = this.add
      .rectangle(0, 0, w, h, small ? 0x1a0f22 : 0x8a4b1e, small ? 0.75 : 1)
      .setStrokeStyle(3, 0xffd27a);
    const label = this.add
      .text(0, 0, text, {
        fontFamily: 'monospace',
        fontSize: small ? '18px' : '26px',
        fontStyle: 'bold',
        color: '#ffe9c4',
        stroke: '#2a160c',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    const box = this.add.container(x, y, [bg, label]).setDepth(8).setSize(w, h);
    box.setInteractive({ useHandCursor: true });
    box.on('pointerover', () => bg.setStrokeStyle(3, 0xffffff));
    box.on('pointerout', () => bg.setStrokeStyle(3, 0xffd27a));
    box.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      onClick();
    });
    return box;
  }
}
