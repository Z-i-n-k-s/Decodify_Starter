import { registerEntity } from '@/core/Registry';
import { Coin, isPickupKind } from '@/entities/Coin';
import { Heart } from '@/entities/Heart';
import { Palm, isPalmVariant } from '@/entities/Palm';
import { Goal, isGoalVariant } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { Walker } from '@/entities/enemies/Walker';
import { Shell } from '@/entities/enemies/Shell';
import { Crab } from '@/entities/enemies/Crab';
import { Poker } from '@/entities/enemies/Poker';
import { Tooth } from '@/entities/enemies/Tooth';
import { Brute } from '@/entities/enemies/Brute';
import { isStandKind, Stand } from '@/entities/Stand';
import { Barrel } from '@/entities/Barrel';
import { Wreck } from '@/entities/Wreck';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

// `"kind": "silver" | "gold" | "gem"` picks the pickup; silver by default.
registerEntity('coin', (scene, spec) =>
  new Coin(scene, spec.x, spec.y, isPickupKind(spec.kind) ? spec.kind : 'silver'),
);
registerEntity('coin.gold', (scene, spec) => new Coin(scene, spec.x, spec.y, 'gold'));
registerEntity('gem', (scene, spec) => new Coin(scene, spec.x, spec.y, 'gem'));

// Clam turret that spits pearls at the hero.
// `"facing": "left" | "right" | "auto"`, `"delay"` ms between shots, `"range"` in tiles.
registerEntity('enemy.shell', (scene, spec) =>
  new Shell(scene, spec.x, spec.y, {
    facing: spec.facing === 'left' || spec.facing === 'right' ? spec.facing : 'auto',
    delay: typeof spec.delay === 'number' ? spec.delay : undefined,
    range: typeof spec.range === 'number' ? spec.range : undefined,
  }),
);

// Crabby: waits, then slowly chases the hero along its plank. Takes 2 hits.
// `"facing": "left" | "right"` (default left).
registerEntity('enemy.crab', (scene, spec) => new Crab(scene, spec.x, spec.y, spec.facing === 'right' ? 1 : -1));

// Wooden stand in the flooded hold. `"kind"`: small | medium | long | tall | broken.
// The plank top lines up with the top of tile (x, y). Optional `"scale"`.
registerEntity('stand', (scene, spec) =>
  new Stand(scene, spec.x, spec.y, isStandKind(spec.kind) ? spec.kind : 'medium', typeof spec.scale === 'number' ? spec.scale : undefined),
);

// Fortress enemies. Poker: spear thrust, 1 hit. Tooth: grabs and bites, 1 hit.
// Brute: the treasure guard boss, 4 hits, with a health bar.
registerEntity('enemy.poker', (scene, spec) => new Poker(scene, spec.x, spec.y, spec.facing === 'right' ? 1 : -1));
registerEntity('enemy.tooth', (scene, spec) => new Tooth(scene, spec.x, spec.y));
registerEntity('enemy.brute', (scene, spec) => new Brute(scene, spec.x, spec.y));

// Floating barrel: sinks a moment after you land on it, then resurfaces.
registerEntity('barrel', (scene, spec) => new Barrel(scene, spec.x, spec.y));

// Background shipwreck (scenery). `"scale"`, `"flip"`.
registerEntity('deco.wreck', (scene, spec) =>
  new Wreck(scene, spec.x, spec.y, typeof spec.scale === 'number' ? spec.scale : undefined, spec.flip === true),
);

// Extra life.
registerEntity('heart', (scene, spec) => new Heart(scene, spec.x, spec.y));

// Scenery: `"variant": "small" | "large" | "left" | "right" | "bg" | "bg-small"`.
registerEntity('deco.palm', (scene, spec) =>
  new Palm(scene, spec.x, spec.y, isPalmVariant(spec.variant) ? spec.variant : 'small', spec.flip === true),
);

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

// `"variant": "map"` (default, levels 1–3) or `"treasure"` (final level).
registerEntity('goal', (scene, spec) => {
  const goal = new Goal(
    scene,
    spec.x,
    spec.y,
    isGoalVariant(spec.variant) ? spec.variant : 'map',
    typeof spec.fragment === 'number' ? spec.fragment : 1,
  );
  // `"locked": true`: chained shut until a boss (the Brute) is beaten.
  if (spec.locked === true) goal.lock();
  return goal;
});

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

// TODO(workshop): register your NPC here (challenge 1).
// TODO(workshop): register your enemy here (challenge 2).
// TODO(workshop): register your collectible here (challenge 6).
//
// One line each. The walkthroughs are in docs/CHALLENGES.md.
//
// Pattern:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.
