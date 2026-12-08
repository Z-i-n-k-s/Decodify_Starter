import Phaser from 'phaser';
import { GAME } from '@/config/game';

/** The menu paintings are 1672×941; the game is 1280×720. */
export const ART_WIDTH = 1672;
export const ART_SCALE = GAME.WIDTH / ART_WIDTH;

/** Convert a point measured on the 1672-wide painting to game pixels. */
export const art = (value: number): number => value * ART_SCALE;

/** Full-screen painting, scaled to cover the game. Returns null if it failed to load. */
export function paintBackdrop(scene: Phaser.Scene, key: string): Phaser.GameObjects.Image | null {
  if (!scene.textures.exists(key)) return null;
  const image = scene.add.image(GAME.WIDTH / 2, GAME.HEIGHT / 2, key);
  image.setScale(Math.max(GAME.WIDTH / image.width, GAME.HEIGHT / image.height));
  return image;
}

export interface Hotspot {
  zone: Phaser.GameObjects.Zone;
  glow: Phaser.GameObjects.Graphics;
  /** Show the hover glow (also used for keyboard focus). */
  setFocus(on: boolean): void;
}

/**
 * Click area over a button painted into the art. The art already looks like a
 * button, so the hotspot only adds a soft glow on hover and a press dip.
 * Rect is the painted button's box on the 1672-wide painting.
 */
export function paintedButton(
  scene: Phaser.Scene,
  rect: { x: number; y: number; w: number; h: number },
  onClick: () => void,
): Hotspot {
  const x = art(rect.x);
  const y = art(rect.y);
  const w = art(rect.w);
  const h = art(rect.h);
  const cx = x + w / 2;
  const cy = y + h / 2;

  const glow = scene.add.graphics({ x: cx, y: cy });
  glow.fillStyle(0xfff2c0, 1);
  glow.fillRoundedRect(-w / 2, -h / 2, w, h, Math.min(18, h / 2));
  glow.setBlendMode(Phaser.BlendModes.ADD);
  glow.setAlpha(0);

  const zone = scene.add.zone(cx, cy, w, h).setInteractive({ useHandCursor: true });

  const setFocus = (on: boolean): void => {
    scene.tweens.killTweensOf(glow);
    scene.tweens.add({ targets: glow, alpha: on ? 0.16 : 0, duration: 140 });
  };

  zone.on('pointerover', () => setFocus(true));
  // Act only when the press started here too, so a release carried over from
  // the previous screen never clicks a button by accident.
  let armed = false;
  zone.on('pointerout', () => {
    armed = false;
    setFocus(false);
  });
  zone.on('pointerdown', () => {
    armed = true;
    glow.setAlpha(0.3);
    scene.tweens.add({ targets: glow, alpha: 0.16, duration: 160 });
  });
  zone.on('pointerup', () => {
    if (!armed) return;
    armed = false;
    onClick();
  });

  return { zone, glow, setFocus };
}
