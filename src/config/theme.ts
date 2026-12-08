import type { Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "cave"`.
 *
 * Colours are plain numbers so you can pass them straight to Phaser.
 * Add a theme here and it is instantly usable in any level JSON.
 */
export const THEMES: Record<ThemeName, Theme> = {
  island: {
    sky: 0xf6d9a8,
    hillFar: 0x9fbf9a,
    hillNear: 0x6f9a7a,
    cloud: 0xfff4dc,
    accent: 0x2f7a6a,
    backdrop: 'bg-sunset',
  },
  sunsetSea: {
    sky: 0xf7a35c,
    hillFar: 0x8f7bd8,
    hillNear: 0x6a8fe0,
    cloud: 0xffe2c4,
    accent: 0xe36a4f,
    backdrop: 'bg-level2',
  },
  shipHold: {
    sky: 0x2a1622,
    hillFar: 0x4a2a2a,
    hillNear: 0x5a3326,
    cloud: 0xffd9a0,
    accent: 0xf0a040,
    backdrop: 'bg-level3',
    clouds: false,
  },
  fortress: {
    sky: 0x1c1428,
    hillFar: 0x2e2340,
    hillNear: 0x3b2d52,
    cloud: 0xb7a6d8,
    accent: 0xe0a040,
    backdrop: 'bg-level4',
    clouds: false,
    ground: 'stone',
  },
  sky: {
    sky: 0xbfeeff,
    hillFar: 0x9fd3e8,
    hillNear: 0x7bbcd6,
    cloud: 0xffffff,
    accent: 0x2f6f9a,
    backdrop: 'bg-sky',
  },
  night: {
    sky: 0x120d24,
    hillFar: 0x2b2450,
    hillNear: 0x3b3166,
    cloud: 0x6a5f9c,
    accent: 0xb59cff,
    backdrop: 'bg-night',
  },
  meadow: {
    sky: 0x7dc4e8,
    hillFar: 0x9fd39a,
    hillNear: 0x6fb56a,
    cloud: 0xf6fbff,
    accent: 0x3f8f4a,
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
  },
  dusk: {
    sky: 0x3b2b57,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0xf0b8a8,
    accent: 0xe38f5c,
  },
};

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return THEMES.island;
}
