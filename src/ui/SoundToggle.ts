import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { bus } from '@/core/EventBus';
import { audio } from '@/systems/Audio';

/**
 * Round speaker button: click to switch sound on/off. Mirrors the `M` key,
 * because every toggle goes through `audio.toggleMute()` and every button
 * listens for `audio:muted`.
 */
export class SoundToggle extends Phaser.GameObjects.Container {
  private icon: Phaser.GameObjects.Graphics;
  private unsubscribe?: () => void;

  constructor(scene: Phaser.Scene, x: number, y: number, radius = 22) {
    super(scene, x, y);

    const disc = scene.add.circle(0, 0, radius, 0x3a2416, 0.75).setStrokeStyle(3, 0xfff6e0, 0.9);
    this.icon = scene.add.graphics();
    this.add([disc, this.icon]);
    this.setSize(radius * 2, radius * 2);
    this.setDepth(DEPTH.hud);
    this.setInteractive(new Phaser.Geom.Circle(radius, radius, radius), Phaser.Geom.Circle.Contains);
    this.input!.cursor = 'pointer';

    this.on('pointerover', () => disc.setFillStyle(0x5a3a22, 0.9));
    this.on('pointerout', () => disc.setFillStyle(0x3a2416, 0.75));
    this.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      audio.toggleMute();
      this.setScale(0.85);
      scene.tweens.add({ targets: this, scale: 1, duration: 160, ease: 'Back.easeOut' });
    });

    this.draw(audio.muted);
    this.unsubscribe = bus.on('audio:muted', ({ muted }) => this.draw(muted));
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.unsubscribe?.());

    scene.add.existing(this);
  }

  private draw(muted: boolean): void {
    const g = this.icon;
    g.clear();
    g.fillStyle(0xfff6e0, 1);
    // speaker body + cone
    g.fillRect(-11, -5, 6, 10);
    g.fillTriangle(-6, -5, 3, -12, 3, 12);
    g.fillTriangle(-6, 5, 3, -12, 3, 12);
    g.lineStyle(3, muted ? 0xff6b6b : 0xfff6e0, 1);
    if (muted) {
      g.lineBetween(7, -7, 15, 7);
      g.lineBetween(15, -7, 7, 7);
    } else {
      g.beginPath();
      g.arc(4, 0, 7, -0.9, 0.9);
      g.strokePath();
      g.beginPath();
      g.arc(4, 0, 12, -0.9, 0.9);
      g.strokePath();
    }
  }
}
