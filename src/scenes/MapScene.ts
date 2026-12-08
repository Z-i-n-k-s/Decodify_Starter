import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, STORY } from '@/config/game';
import { mapFragmentKey } from '@/content/assets';
import { hasStory } from '@/scenes/StoryScene';
import { getLevel, levelNumber } from '@/levels/worlds';
import { audio } from '@/systems/Audio';
import { gameState } from '@/systems/GameState';
import { SoundToggle } from '@/ui/SoundToggle';

interface MapSceneData {
  /** The level just finished. */
  levelId: string;
  /** The level the fragment leads to, if it exists yet. */
  nextId?: string;
}

/**
 * Between levels: the fragment just found drops into the treasure map, then
 * the next level starts. Enter / Space / click skips the wait.
 */
export class MapScene extends Phaser.Scene {
  private leaving = false;
  private nextId?: string;

  constructor() {
    super(SCENES.MAP);
  }

  create(data: MapSceneData): void {
    this.leaving = false;
    this.nextId = data.nextId;
    const found = Math.min(levelNumber(data.levelId), STORY.FRAGMENTS);
    const next = data.nextId ? getLevel(data.nextId) : undefined;
    const cx = GAME.WIDTH / 2;

    this.cameras.main.setBackgroundColor(0x1b120b);
    this.cameras.main.fadeIn(450, 20, 12, 6);

    // Parchment panel.
    this.add.rectangle(cx, 360, 820, 520, 0xe9d3a4).setStrokeStyle(8, 0x6b4423);
    this.add.rectangle(cx, 360, 780, 480, 0xf3e2bb).setStrokeStyle(2, 0xb8925a);

    const ink = { fontFamily: GAME.FONT, color: '#4a2c14', fontStyle: 'bold' };
    this.add.text(cx, 150, 'MAP FRAGMENT FOUND!', { ...ink, fontSize: '44px' }).setOrigin(0.5);
    this.add
      .text(cx, 204, `${found} of ${STORY.FRAGMENTS} pieces of the treasure map`, {
        ...ink,
        fontSize: '22px',
        fontStyle: 'normal',
      })
      .setOrigin(0.5);

    // One slot per fragment; earlier ones are already in, the new one drops in.
    const slot = 150;
    const startX = cx - ((STORY.FRAGMENTS - 1) * (slot + 24)) / 2;
    for (let i = 0; i < STORY.FRAGMENTS; i++) {
      const x = startX + i * (slot + 24);
      this.add.rectangle(x, 340, slot, slot, 0xd9c08c).setStrokeStyle(3, 0x8a6236, 0.8);
      this.add
        .text(x, 340, '?', { ...ink, fontSize: '64px', color: '#b8925a' })
        .setOrigin(0.5)
        .setAlpha(i < found ? 0 : 1);
      if (i >= found) continue;

      const piece = this.add.image(x, 340, mapFragmentKey(i + 1)).setDisplaySize(slot - 16, slot - 16);
      if (i === found - 1) {
        const size = piece.displayWidth;
        piece.setPosition(x, 80).setDisplaySize(size * 2, size * 2).setAngle(-40).setAlpha(0);
        this.tweens.add({
          targets: piece,
          y: 340,
          angle: 0,
          alpha: 1,
          displayWidth: size,
          displayHeight: size,
          duration: 700,
          delay: 350,
          ease: 'Back.easeOut',
          onComplete: () => {
            this.cameras.main.shake(120, 0.004);
            this.sparkle(x, 340);
          },
        });
      }
    }

    const lines = next
      ? [`It points the way to Level ${levelNumber(next.id)}: ${next.name}`, 'Press ENTER to set sail']
      : found < STORY.FRAGMENTS
        ? ['The next island is still uncharted…', 'Press ENTER to return to the level list']
        : ['The map is complete! The treasure awaits.', 'Press ENTER to continue'];
    this.add.text(cx, 470, lines[0]!, { ...ink, fontSize: '24px', fontStyle: 'normal' }).setOrigin(0.5);
    const prompt = this.add.text(cx, 530, lines[1]!, { ...ink, fontSize: '20px', color: '#8a4b1c' }).setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });

    this.add
      .text(cx, 586, `Score ${gameState.score}   ·   Lives ${gameState.lives}`, {
        ...ink,
        fontSize: '18px',
        fontStyle: 'normal',
      })
      .setOrigin(0.5);

    new SoundToggle(this, GAME.WIDTH - 40, 40).setDepth(DEPTH.hud);
    audio.bindMuteKey(this);

    // Give the drop-in a moment before input can skip it.
    this.time.delayedCall(700, () => {
      this.input.keyboard?.on('keydown-ENTER', () => this.continue());
      this.input.keyboard?.on('keydown-SPACE', () => this.continue());
      this.input.on('pointerdown', () => this.continue());
    });
    this.time.delayedCall(6000, () => this.continue());
  }

  private continue(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(400, 20, 12, 6);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (this.nextId) {
        gameState.startLevel(this.nextId);
        // A story between the levels? Tell it first; it starts the level.
        if (hasStory(this.nextId)) this.scene.start(SCENES.STORY, { levelId: this.nextId });
        else this.scene.start(SCENES.GAME, { levelId: this.nextId });
      } else {
        gameState.reset();
        this.scene.start(SCENES.LEVEL_SELECT);
      }
    });
  }

  private sparkle(x: number, y: number): void {
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const dot = this.add.circle(x, y, 5, 0xffd166).setDepth(DEPTH.effects);
      this.tweens.add({
        targets: dot,
        x: x + Math.cos(angle) * 110,
        y: y + Math.sin(angle) * 110,
        alpha: 0,
        scale: 0.3,
        duration: 600,
        ease: 'Cubic.easeOut',
        onComplete: () => dot.destroy(),
      });
    }
  }
}
