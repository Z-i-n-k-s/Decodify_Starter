import Phaser from 'phaser';

/**
 * Every external file the game loads, in one place.
 *
 * The art ships as one PNG per animation frame (see `public/game/`), so each
 * frame is loaded as its own texture and animations are assembled from those
 * keys. Keeping the manifest as data means adding a frame is a one-line change.
 */

const ROOT = 'game';

/** A frame sequence: `count` files named `${first}..` inside `dir`. */
interface FrameSet {
  /** Texture key prefix; frame N gets the key `${key}-${N}`. */
  key: string;
  dir: string;
  /** File names (without folder). */
  files: string[];
}

/** Crabby animation folders: [state, folder, file label, frame count]. */
export type CrabState = 'idle' | 'run' | 'jump' | 'fall' | 'ground' | 'anticipation' | 'attack' | 'hit' | 'deadHit' | 'deadGround';
const CRAB_STATES: [CrabState, string, string, number][] = [
  ['idle', '01-Idle', 'Idle', 9],
  ['run', '02-Run', 'Run', 6],
  ['jump', '03-Jump', 'Jump', 3],
  ['fall', '04-Fall', 'Fall', 1],
  ['ground', '05-Ground', 'Ground', 2],
  ['anticipation', '06-Anticipation', 'Anticipation', 3],
  ['attack', '07-Attack', 'Attack', 4],
  ['hit', '08-Hit', 'Hit', 4],
  ['deadHit', '09-Dead Hit', 'Dead Hit', 4],
  ['deadGround', '10-Dead Ground', 'Dead Ground', 4],
];

const numbered = (from: number, to: number, ext = '.png'): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => `${from + i}${ext}`);

/* ----------------------------------------------------------------- keys */

export const ART = {
  bgSunset: 'bg-sunset',
  bgSky: 'bg-sky',
  bgNight: 'bg-night',
  clouds: ['cloud-1', 'cloud-2', 'cloud-3'],
  heart: 'heart',
  spikes: 'spikes',
  land: {
    left: 'land-1',
    mid: ['land-2', 'land-3', 'land-4'],
    right: 'land-5',
    single: 'land-float',
    colTop: 'land-htop',
    colMid: 'land-hmid',
    colBottom: 'land-hbottom',
  },
  pearl: 'pearl',
  mapFragment: 'map-fragment',
  /** One map art per fragment, in level order. */
  mapFragments: ['map-fragment', 'map-fragment-2'],
  /** The map piece you pick up at the end of levels 1–3. */
  mapPiece: 'map-piece',
  bgLevel2: 'bg-level2',
  bgLevel3: 'bg-level3',
  bgLevel4: 'bg-level4',
  /** Menu screens (title, level select, win, game over). */
  menu: {
    title: 'menu-title',
    win: 'menu-win',
    gameOver: 'menu-gameover',
    selectBg: 'menu-select-bg',
    banner: 'menu-banner',
    ribbon: 'menu-ribbon',
    card: 'menu-card',
    cardSelected: 'menu-card-selected',
    cardLocked: 'menu-card-locked',
    play: 'menu-play',
    playHover: 'menu-play-hover',
    playPressed: 'menu-play-pressed',
    locked: 'menu-locked',
    coin: 'menu-coin',
    thumbs: ['menu-thumb-1', 'menu-thumb-2', 'menu-thumb-3', 'menu-thumb-4'],
  },
  stone: { top: 'stone-top', fill: 'stone-fill' },
  stands: {
    small: 'stand-small',
    medium: 'stand-medium',
    long: 'stand-long',
    tall: 'stand-tall',
    broken: 'stand-broken',
  },
  shipHull: 'ship-hull',
  ropeLadder: 'rope-ladder',
} as const;

/** Every animated frame set. Keys are used by `frameKeys()` and the anims. */
const FRAME_SETS: FrameSet[] = [
  // Hero. Left and right are separate drawings (the sword hand changes), so
  // we never mirror with flipX.
  ...(['idle', 'run', 'jump', 'fall'] as const).flatMap((state) =>
    (['left', 'right'] as const).map((dir) => ({
      key: `hero-${state}-${dir}`,
      dir: `player/${state}_${dir}`,
      files: numbered(1, { idle: 5, run: 6, jump: 1, fall: 1 }[state]),
    })),
  ),
  ...(['left', 'right'] as const).map((dir) => ({
    key: `hero-attack-${dir}`,
    dir: `player/Attack/${dir}`,
    files: numbered(1, 3),
  })),

  // Sword slash arc (Attack2 art), drawn in front of the hero on every swing.
  ...(['left', 'right'] as const).map((dir) => ({
    key: `slash-${dir}`,
    dir: `player/Attack2/${dir}`,
    files: numbered(1, 3),
  })),
  // Hit spark reuses the right-facing slash frames.
  { key: 'spark', dir: 'player/Attack2/right', files: numbered(1, 3) },

  // Shell turret: separate left/right drawings, 5-frame bite.
  { key: 'shell-idle-left', dir: 'enemies/shell_left/idle', files: numbered(1, 1) },
  { key: 'shell-idle-right', dir: 'enemies/shell_right/idle', files: numbered(1, 1) },
  { key: 'shell-attack-left', dir: 'enemies/shell_left/attack', files: numbered(1, 5) },
  { key: 'shell-attack-right', dir: 'enemies/shell_right/attack', files: numbered(1, 5) },

  // Crabby: one drawing per frame, mirrored with flipX for direction.
  ...CRAB_STATES.map(([state, folder, label, count]) => ({
    key: `crab-${state}`,
    dir: `enemies/crabby/${folder}`,
    files: numbered(1, count).map((f) => `${label} ${f.padStart(6, '0')}`),
  })),

  { key: 'crab-fx', dir: 'enemies/crabby/11-Attack Effect', files: numbered(1, 3).map((f) => `Attack Effect 0${f}`) },

  // Fortress enemies: two-frame walks and a single attack pose per side.
  ...(['poker', 'brute'] as const).flatMap((who) =>
    (['left', 'right'] as const).flatMap((dir) => [
      { key: `${who}-walk-${dir}`, dir: `level4/${who}/walk_${dir}`, files: numbered(1, 2) },
      { key: `${who}-attack-${dir}`, dir: `level4/${who}/attack_${dir}`, files: numbered(1, 1) },
    ]),
  ),
  // Tooth: 8-frame idle (faces the viewer) and 6-frame runs per side.
  { key: 'tooth-idle', dir: 'enemies/tooth/idle', files: numbered(0, 7) },
  { key: 'tooth-run-left', dir: 'enemies/tooth/run_left', files: numbered(1, 6) },
  { key: 'tooth-run-right', dir: 'enemies/tooth/run_right', files: numbered(1, 6) },
  { key: 'hit-spark', dir: 'level4/fx/hit_spark', files: numbered(1, 2) },

  // Floating barrel: 0 afloat, 1 bobbing, 2 going under, 3 splash.
  { key: 'barrel', dir: 'level2/barrel', files: numbered(1, 4) },

  // Pickups.
  { key: 'coin-silver', dir: 'items/silver', files: numbered(0, 3) },
  { key: 'coin-gold', dir: 'items/gold', files: numbered(0, 3) },
  { key: 'gem', dir: 'items/gem', files: numbered(0, 3) },
  { key: 'chest', dir: 'items/chest', files: numbered(0, 1) },

  // World.
  { key: 'water-top', dir: 'terrain/water/animation', files: numbered(1, 3) },
  { key: 'water-fill', dir: 'terrain/water', files: numbered(1, 4) },
  { key: 'palm-small', dir: 'terrain/palm/small_fg', files: numbered(1, 4).map((f) => `small_${f}`) },
  { key: 'palm-large', dir: 'terrain/palm/large_fg', files: numbered(1, 4).map((f) => `large_${f}`) },
  { key: 'palm-left', dir: 'terrain/palm/left_fg', files: numbered(0, 3) },
  { key: 'palm-right', dir: 'terrain/palm/right_fg', files: numbered(0, 3) },
  { key: 'palm-bg', dir: 'terrain/palm/large_bg', files: numbered(0, 3) },
  { key: 'palm-bg-small', dir: 'terrain/palm/small_bg', files: numbered(1, 4).map((f) => `bg_palm_${f}`) },
];

const SINGLES: Record<string, string> = {
  [ART.bgSunset]: 'background/BG.png',
  [ART.bgSky]: 'background/1.png',
  [ART.bgNight]: 'background/2.png',
  'cloud-1': 'clouds/1.png',
  'cloud-2': 'clouds/2.png',
  'cloud-3': 'clouds/3.png',
  [ART.heart]: 'health/heart.png',
  [ART.spikes]: 'enemies/spikes/spikes.png',
  [ART.pearl]: 'enemies/pearl/pearl.png',
  [ART.mapFragment]: 'items/map/fragment.png',
  'map-fragment-2': 'items/map/fragment-2.png',
  [ART.mapPiece]: 'items/map/map_piece.png',
  [ART.bgLevel2]: 'background/level2.png',
  [ART.bgLevel3]: 'background/level3.webp',
  [ART.bgLevel4]: 'background/level4.png',
  'menu-title': 'menu/title.webp',
  'menu-select-bg': 'menu/select_bg.webp',
  'menu-banner': 'menu/title_banner.png',
  'menu-ribbon': 'menu/subtitle_ribbon.png',
  'menu-card': 'menu/card_normal.png',
  'menu-card-selected': 'menu/card_selected.png',
  'menu-card-locked': 'menu/card_locked.png',
  'menu-play': 'menu/play_normal.png',
  'menu-play-hover': 'menu/play_hover.png',
  'menu-play-pressed': 'menu/play_pressed.png',
  'menu-locked': 'menu/locked_normal.png',
  'menu-coin': 'menu/coin_menu.png',
  'menu-thumb-1': 'menu/thumb_01.png',
  'menu-thumb-2': 'menu/thumb_02.png',
  'menu-thumb-3': 'menu/thumb_03.png',
  'menu-thumb-4': 'menu/thumb_04.png',
  'stone-top': 'level4/stones/ground_top.png',
  'stone-fill': 'level4/stones/ground_fill.png',
  'stand-small': 'level3/stands/stand_small.png',
  'stand-medium': 'level3/stands/stand_medium.png',
  'stand-long': 'level3/stands/stand_long.png',
  'stand-tall': 'level3/stands/stand_tall.png',
  'stand-broken': 'level3/stands/stand_broken.png',
  [ART.shipHull]: 'level2/wreck/ship_hull.png',
  [ART.ropeLadder]: 'level2/wreck/rope_ladder.png',
  'land-1': 'terrain/land/1.png',
  'land-2': 'terrain/land/2.png',
  'land-3': 'terrain/land/3.png',
  'land-4': 'terrain/land/4.png',
  'land-5': 'terrain/land/5.png',
  'land-float': 'terrain/land/float.png',
  'land-htop': 'terrain/land/htop.png',
  'land-hmid': 'terrain/land/hmid.png',
  'land-hbottom': 'terrain/land/hbottom.png',
};

export const SFX = {
  jump: 'sfx-jump',
  coin: 'sfx-coin',
  gem: 'sfx-gem',
  hurt: 'sfx-hurt',
  death: 'sfx-death',
  run: 'sfx-run',
  music: 'music-main',
} as const;

const AUDIO: Record<string, string> = {
  [SFX.jump]: 'sound/jump.mp3',
  [SFX.coin]: 'sound/coinpicked.mp3',
  [SFX.gem]: 'sound/diamond.mp3',
  [SFX.hurt]: 'sound/damaged.mp3',
  [SFX.death]: 'sound/death.mp3',
  [SFX.run]: 'sound/running.mp3',
  [SFX.music]: 'sound/backgroundmusic.mp3',
};

/** Texture keys for every frame of a frame set, in order. */
/** The art for map fragment `n` (1-based). Falls back to the first fragment. */
export function mapFragmentKey(n: number): string {
  return ART.mapFragments[n - 1] ?? ART.mapFragment;
}

export function frameKeys(setKey: string): string[] {
  const set = FRAME_SETS.find((s) => s.key === setKey);
  return set ? set.files.map((_, i) => `${set.key}-${i}`) : [];
}

/** Queue every file. Call from a scene's `preload()`. */
export function loadGameAssets(scene: Phaser.Scene): void {
  const load = scene.load;
  for (const set of FRAME_SETS) {
    set.files.forEach((file, i) => load.image(`${set.key}-${i}`, `${ROOT}/${set.dir}/${file}`));
  }
  for (const [key, path] of Object.entries(SINGLES)) load.image(key, `${ROOT}/${path}`);
  for (const [key, path] of Object.entries(AUDIO)) load.audio(key, `${ROOT}/${path}`);
}

/* ----------------------------------------------------------- animations */

export const ANIM = {
  hero: (state: HeroState, dir: Facing) => `hero-${state}-${dir}`,
  coinSilver: 'coin-silver',
  coinGold: 'coin-gold',
  gem: 'gem',
  waterTop: 'water-top',
  spark: 'spark',
  slash: (dir: Facing) => `slash-${dir}`,
  shellAttack: (dir: Facing) => `shell-attack-${dir}`,
  crab: (state: CrabState) => `crab-${state}`,
  pokerWalk: (dir: Facing) => `poker-walk-${dir}`,
  bruteWalk: (dir: Facing) => `brute-walk-${dir}`,
  toothIdle: 'tooth-idle',
  toothRun: (dir: Facing) => `tooth-run-${dir}`,
  hitSpark: 'hit-spark',
  barrelSink: 'barrel-sink',
  palm: (variant: PalmVariant) => `palm-${variant}`,
} as const;

export type HeroState = 'idle' | 'run' | 'jump' | 'fall' | 'attack';
export type Facing = 'left' | 'right';
export type PalmVariant = 'small' | 'large' | 'left' | 'right' | 'bg' | 'bg-small';
export const PALM_VARIANTS: PalmVariant[] = ['small', 'large', 'left', 'right', 'bg', 'bg-small'];

/** Frame rate and loop count for each animated set. */
const ANIM_RATES: Record<string, { rate: number; repeat: number }> = {
  idle: { rate: 8, repeat: -1 },
  run: { rate: 14, repeat: -1 },
  jump: { rate: 1, repeat: 0 },
  fall: { rate: 1, repeat: 0 },
  // Slow enough to read each pose: wind-up, swing, follow-through.
  attack: { rate: 9, repeat: 0 },
};

/** Build every animation from the loaded frames. Safe to call twice. */
export function registerGameAnimations(scene: Phaser.Scene): void {
  const make = (key: string, setKey: string, frameRate: number, repeat: number) => {
    if (scene.anims.exists(key)) return;
    const frames = frameKeys(setKey)
      .filter((k) => scene.textures.exists(k))
      .map((k) => ({ key: k }));
    if (frames.length === 0) return;
    scene.anims.create({ key, frames, frameRate, repeat });
  };

  for (const state of ['idle', 'run', 'jump', 'fall', 'attack'] as const) {
    for (const dir of ['left', 'right'] as const) {
      const key = ANIM.hero(state, dir);
      const { rate, repeat } = ANIM_RATES[state]!;
      make(key, key, rate, repeat);
    }
  }

  make(ANIM.coinSilver, 'coin-silver', 10, -1);
  make(ANIM.coinGold, 'coin-gold', 10, -1);
  make(ANIM.gem, 'gem', 8, -1);
  make(ANIM.waterTop, 'water-top', 5, -1);
  make(ANIM.spark, 'spark', 20, 0);
  // Same rate as the hero swing, so the arc appears on the blade frame.
  make(ANIM.slash('left'), 'slash-left', 9, 0);
  make(ANIM.slash('right'), 'slash-right', 9, 0);
  const crabRates: Record<CrabState, [number, number]> = {
    // Slightly slower rates read smoother on these small 72×32 frames.
    idle: [8, -1],
    run: [10, -1],
    jump: [9, 0],
    fall: [1, 0],
    ground: [9, 0],
    anticipation: [8, 0],
    attack: [11, 0],
    hit: [11, 0],
    deadHit: [10, 0],
    deadGround: [8, 0],
  };
  for (const [state, [rate, repeat]] of Object.entries(crabRates) as [CrabState, [number, number]][]) {
    make(ANIM.crab(state), `crab-${state}`, rate, repeat);
  }
  make('crab-fx', 'crab-fx', 14, 0);
  for (const dir of ['left', 'right'] as const) {
    // Only two walk drawings: a slow cadence, with code adding bob and lean.
    make(ANIM.pokerWalk(dir), `poker-walk-${dir}`, 5, -1);
    make(ANIM.bruteWalk(dir), `brute-walk-${dir}`, 4, -1);
    make(ANIM.toothRun(dir), `tooth-run-${dir}`, 12, -1);
  }
  make(ANIM.toothIdle, 'tooth-idle', 9, -1);
  make(ANIM.hitSpark, 'hit-spark', 16, 0);
  make(ANIM.shellAttack('left'), 'shell-attack-left', 12, 0);
  make(ANIM.shellAttack('right'), 'shell-attack-right', 12, 0);
  // Sinking plays frames 1..3 (bob, dip, splash); rising plays it backwards.
  if (!scene.anims.exists(ANIM.barrelSink)) {
    const frames = frameKeys('barrel').slice(1).filter((k) => scene.textures.exists(k)).map((key) => ({ key }));
    if (frames.length) scene.anims.create({ key: ANIM.barrelSink, frames, frameRate: 7, repeat: 0 });
  }
  for (const variant of PALM_VARIANTS) make(ANIM.palm(variant), `palm-${variant}`, 6, -1);
}
