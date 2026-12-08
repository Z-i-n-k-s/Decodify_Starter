import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';

/** Anything a bubble can float above: the hero, an enemy, a fixed point. */
export interface BubbleAnchor {
  x: number;
  y: number;
  active?: boolean;
  body?: { top: number } | null;
}

export interface BubbleStyle {
  name: string;
  nameColor: string;
  fill: number;
  border: number;
  textColor: string;
}

const PAD_X = 12;
const PAD_Y = 8;
const MAX_WIDTH = 260;
const TAIL = 10;

/**
 * A comic speech bubble (speaker name + line) that floats above a moving
 * anchor. If the anchor is destroyed mid-line (a guard knocked out), the
 * bubble stays where it last was and finishes, so nothing ever points at a
 * dead object.
 */
export class SpeechBubble {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private anchor: BubbleAnchor;
  private last: { x: number; y: number };
  private closed = false;
  private halfWidth = 0;
  private height = 0;

  constructor(scene: Phaser.Scene, anchor: BubbleAnchor, text: string, style: BubbleStyle, durationMs: number) {
    this.scene = scene;
    this.anchor = anchor;
    this.last = this.anchorPoint();

    const name = scene.add.text(0, 0, style.name.toUpperCase(), {
      fontFamily: GAME.FONT,
      fontSize: '13px',
      fontStyle: 'bold',
      color: style.nameColor,
    });
    const line = scene.add.text(0, 0, text, {
      fontFamily: GAME.FONT,
      fontSize: '17px',
      color: style.textColor,
      wordWrap: { width: MAX_WIDTH - PAD_X * 2 },
    });

    const w = Math.max(name.width, line.width) + PAD_X * 2;
    const h = name.height + line.height + PAD_Y * 2 + 2;
    this.halfWidth = w / 2;
    this.height = h + TAIL;
    name.setPosition(-w / 2 + PAD_X, -h - TAIL + PAD_Y);
    line.setPosition(-w / 2 + PAD_X, -h - TAIL + PAD_Y + name.height + 2);

    const box = scene.add.graphics();
    box.fillStyle(style.fill, 0.96);
    box.lineStyle(3, style.border, 1);
    box.fillRoundedRect(-w / 2, -h - TAIL, w, h, 10);
    box.strokeRoundedRect(-w / 2, -h - TAIL, w, h, 10);
    // The tail pointing at the speaker.
    box.fillTriangle(-8, -TAIL - 1.5, 8, -TAIL - 1.5, 0, 0);
    box.lineBetween(-8, -TAIL, 0, 0);
    box.lineBetween(8, -TAIL, 0, 0);

    this.container = scene.add
      .container(this.last.x, this.last.y, [box, name, line])
      .setDepth(DEPTH.effects + 5)
      .setScale(0.6)
      .setAlpha(0);

    scene.tweens.add({ targets: this.container, scale: 1, alpha: 1, duration: 160, ease: 'Back.easeOut' });
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.follow, this);
    scene.time.delayedCall(durationMs, () => this.close());
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  /** Fade out and clean up. Safe to call more than once. */
  close(immediate = false): void {
    if (this.closed) return;
    this.closed = true;
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.follow, this);
    if (immediate || !this.container.active) {
      this.container.destroy();
      return;
    }
    this.scene.tweens.add({
      targets: this.container,
      alpha: 0,
      y: this.container.y - 8,
      duration: 180,
      onComplete: () => this.container.destroy(),
    });
  }

  private anchorPoint(): { x: number; y: number } {
    const a = this.anchor;
    const top = a.body ? a.body.top : a.y;
    return { x: a.x, y: top - 8 };
  }

  private follow(): void {
    if (this.closed || !this.container.active) return;
    if (this.anchor.active !== false) this.last = this.anchorPoint();
    // Keep it inside the camera view horizontally.
    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    const x = Phaser.Math.Clamp(this.last.x, view.left + this.halfWidth + 8, view.right - this.halfWidth - 8);
    // Never above the top of the screen (the HUD lives there).
    const y = Math.max(this.last.y, view.top + this.height + 70);
    this.container.setPosition(x, y);
  }
}
