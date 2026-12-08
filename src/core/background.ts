import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { Theme } from '@/types';

/**
 * Cheap parallax backdrop: three layers of shapes at different scroll factors.
 * No textures, no assets. Swap in tile sprites if you want a richer look.
 */
export function createBackground(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  scene.cameras.main.setBackgroundColor(theme.sky);

  if (theme.backdrop && scene.textures.exists(theme.backdrop)) {
    createImageBackdrop(scene, theme.backdrop, widthPx, theme.clouds !== false);
    return;
  }

  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(0xffffff, 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(0xffffff, 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }
}

/**
 * Painted backdrop: the sunset image scaled to the screen height and scrolled
 * slowly (parallax), plus drifting clouds at two depths.
 */
function createImageBackdrop(scene: Phaser.Scene, key: string, widthPx: number, clouds = true): void {
  const source = scene.textures.get(key).getSourceImage();
  const scale = GAME.HEIGHT / source.height;

  // A TileSprite repeats horizontally, so any level width is covered.
  const sky = scene.add
    .tileSprite(0, 0, GAME.WIDTH, GAME.HEIGHT, key)
    .setOrigin(0)
    .setScrollFactor(0)
    .setDepth(DEPTH.background)
    .setTileScale(scale, scale);
  const parallax = 0.12;
  const follow = () => {
    sky.tilePositionX = (scene.cameras.main.scrollX * parallax) / scale;
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, follow);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, follow));

  if (!clouds) return;
  const cloudKeys = ['cloud-1', 'cloud-2', 'cloud-3'].filter((k) => scene.textures.exists(k));
  if (cloudKeys.length === 0) return;

  let seed = 7;
  const rand = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const layers = [
    { factor: 0.2, scale: 1.1, alpha: 0.75, drift: 6 },
    { factor: 0.35, scale: 1.5, alpha: 0.95, drift: 12 },
  ];
  for (const layer of layers) {
    const span = widthPx * layer.factor + GAME.WIDTH + 400;
    for (let x = -200; x < span; x += 360 + rand() * 260) {
      const cloud = scene.add
        .image(x, 60 + rand() * 230, cloudKeys[Math.floor(rand() * cloudKeys.length)]!)
        .setScrollFactor(layer.factor, 0)
        .setScale(layer.scale)
        .setAlpha(layer.alpha)
        .setDepth(DEPTH.clouds + layer.factor);
      // Slow wind: each cloud drifts right and wraps around.
      scene.tweens.add({
        targets: cloud,
        x: cloud.x + 140,
        duration: (140 / layer.drift) * 1000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }
}
