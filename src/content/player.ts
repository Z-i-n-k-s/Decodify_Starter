import { Player } from '@/entities/Player';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The hero: a pirate drawn as 100×64 frames (one PNG per frame, separate
 * left/right drawings) in `public/game/player/`. Frames are loaded and turned
 * into animations by `src/content/assets.ts`.
 *
 * The hitbox is the torso only, not the sword, so landing on a ledge and
 * brushing past a hazard both feel fair.
 */
export interface PlayerSpec {
  /** Any frame of the hero; sizes the invisible physics sprite. */
  texture: string;
  /** Hitbox in pixels. Its bottom sits on the frame's bottom (the feet). */
  body: { width: number; height: number };
  /** Horizontal distance from the hitbox centre to the frame centre (facing right). */
  artShiftX: number;
  /** Vertical nudge of the art relative to the hitbox bottom. */
  artShiftY: number;
  /** Draw scale of the art. */
  scale: number;
}

export const PLAYER_SPEC: PlayerSpec = {
  texture: 'hero-idle-right-0',
  body: { width: 28, height: 44 },
  artShiftX: 7,
  artShiftY: 1,
  scale: 1,
};

/** Swap this for your own subclass to change how the hero moves. */
export function createPlayer(scene: GameScene, x: number, y: number): Player {
  return new Player(scene, x, y, PLAYER_SPEC);
}
