/** Global game configuration. Change these and the whole game follows. */

export const GAME = {
  /** Internal render resolution. The canvas is scaled to fit the window. */
  WIDTH: 1280,
  HEIGHT: 720,
  /** Size of one tile, in pixels. The island art is drawn on a 64 px grid. */
  TILE_SIZE: 64,
  /** Physics steps per second. */
  FPS: 60,
  FONT: '"Trebuchet MS", system-ui, sans-serif',
  MONO: 'ui-monospace, "Cascadia Mono", Menlo, monospace',
} as const;

/** Draw order. Higher numbers render on top. */
export const DEPTH = {
  background: -100,
  decoBack: -20,
  water: 35,
  hills: -50,
  clouds: -40,
  tiles: 0,
  oneway: 1,
  hazards: 5,
  items: 10,
  platforms: 15,
  enemies: 20,
  npcs: 25,
  player: 30,
  effects: 40,
  hud: 100,
  overlay: 200,
} as const;

export const SCENES = {
  BOOT: 'Boot',
  PRELOAD: 'Preload',
  TITLE: 'Title',
  LEVEL_SELECT: 'LevelSelect',
  GAME: 'Game',
  HUD: 'Hud',
  PAUSE: 'Pause',
  RESULT: 'Result',
  MAP: 'Map',
  STORY: 'Story',
} as const;

/** Life rules. Lives carry across levels; hearts can push you up to MAX. */
export const LIVES = {
  START: 3,
  MAX: 5,
} as const;

/** The adventure: one map fragment per level before the last, treasure on the last. */
export const STORY = {
  LEVELS: 4,
  FRAGMENTS: 3,
} as const;

export const SAVE_KEY = 'decodify.save.v1';
export const TUNING_KEY = 'decodify.tuning.v2';
export const AUDIO_KEY = 'decodify.audio.v1';
