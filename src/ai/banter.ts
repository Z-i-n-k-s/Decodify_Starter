/**
 * Level 4 crew banter: data, prompt and validation.
 *
 * Pure logic (no Phaser, no network), so it is unit-tested directly. The
 * scene side lives in `src/systems/BanterSystem.ts`.
 *
 * How it stays safe:
 *   - `FALLBACK_BANTER` is hand-written and always complete. It is what the
 *     player sees offline, without a key, or while the model is thinking.
 *   - `sanitizeBanter` checks every section of a model reply on its own. A
 *     section that fails any check is replaced by its hand-written version,
 *     so one bad line can never reach the screen.
 */

/** Who is talking. `crew` = a spear pirate (Poker), `boss` = the Brute. */
export type Speaker = 'crew' | 'rook' | 'boss';

export interface BanterLine {
  speaker: Speaker;
  text: string;
}

/** A short back-and-forth, played one bubble after another. */
export type Exchange = BanterLine[];

export interface BanterScript {
  /** A guard spots Rook: "Captain?! You're alive?!" and Rook answers. */
  greetings: Exchange[];
  /** A guard gloats when Rook gets hurt. One line each. */
  hitTaunts: string[];
  /** A guard goes down: its last words, then Rook's reply. */
  crewDefeat: Exchange[];
  /** The Brute wakes up in the treasure hall. */
  bossIntro: Exchange;
  /** The Brute gets angry at half health. */
  bossEnrage: Exchange;
  /** Rook, once the Brute falls. */
  victory: string;
}

export type BanterSection = keyof BanterScript;

/** The level that has banter. */
export const BANTER_LEVEL_ID = '1-4';

/** Hard limits for a line in a speech bubble. */
export const LINE_LIMITS = { maxWords: 14, maxChars: 80 } as const;

/* ------------------------------------------------------------ fallback */

/** Hand-written banter. Always valid; used whenever the AI is not. */
export const FALLBACK_BANTER: BanterScript = {
  greetings: [
    [
      { speaker: 'crew', text: 'Blimey! Captain?! We left you for the sharks!' },
      { speaker: 'rook', text: 'The sharks had better taste than you.' },
      { speaker: 'crew', text: 'Fang will gut you twice for this!' },
      { speaker: 'rook', text: 'Then he can wait in line behind you.' },
    ],
    [
      { speaker: 'crew', text: 'Oi! The captain swam back? Impossible!' },
      { speaker: 'rook', text: 'I float better than your loyalty.' },
      { speaker: 'crew', text: 'That treasure is ours now, old man!' },
      { speaker: 'rook', text: 'Then come and take it from my sword.' },
    ],
    [
      { speaker: 'crew', text: 'Captain… we only followed Fang\'s orders!' },
      { speaker: 'rook', text: 'Funny. You never followed mine that well.' },
      { speaker: 'crew', text: 'Stay back or I\'ll poke you full of holes!' },
      { speaker: 'rook', text: 'Your aim was always worse than your cooking.' },
    ],
  ],
  hitTaunts: [
    'Ha! Still slow as ever, Captain!',
    'Feel that? That\'s mutiny, old man!',
    'Should have stayed in the sea!',
    'Is that all the great Rook has?',
  ],
  crewDefeat: [
    [
      { speaker: 'crew', text: 'Mercy, Captain! Fang made me do it!' },
      { speaker: 'rook', text: 'Fang won\'t save you either.' },
    ],
    [
      { speaker: 'crew', text: 'Arrgh… I should\'ve picked your side!' },
      { speaker: 'rook', text: 'Yes. You should have.' },
    ],
    [
      { speaker: 'crew', text: 'Tell Fang… I tried…' },
      { speaker: 'rook', text: 'I\'ll tell him myself.' },
    ],
  ],
  bossIntro: [
    { speaker: 'boss', text: 'Fang said you drowned. I\'ll finish the job.' },
    { speaker: 'rook', text: 'Fang says a lot. Mostly lies.' },
    { speaker: 'boss', text: 'Nobody gets past me to the gold!' },
    { speaker: 'rook', text: 'Then I\'ll go through you.' },
  ],
  bossEnrage: [
    { speaker: 'boss', text: 'Grrr! Now you\'ve made me angry!' },
    { speaker: 'rook', text: 'Good. Angry men swing wide.' },
  ],
  victory: 'Tie them to the mast. We sail home.',
};

/* --------------------------------------------------------------- prompt */

/** What the model is told about the player's run so far. */
export interface RunStats {
  coins: number;
  score: number;
  lives: number;
  /** Hearts lost per earlier level, e.g. `{ "Jungle Isle": 3 }`. */
  hitsByLevel: Record<string, number>;
}

export const BANTER_SYSTEM = [
  'You write in-game dialogue for a 2D pirate platformer.',
  'Captain Rook was betrayed by his first mate Fang and his own crew, who threw him into the sea and stole his treasure.',
  'He survived, crossed a jungle, the open sea and an abandoned wreck, and now storms the traitors\' fortress.',
  'Write playful, PG-rated pirate insults. No swearing, no slurs, no violence beyond cartoon sword fights.',
  `Every line is at most ${LINE_LIMITS.maxWords - 2} words. No emojis, no stage directions, no quotation marks around lines.`,
  'Reply with one JSON object only, exactly in the requested shape.',
].join('\n');

const L = (speaker: Speaker, text: string): BanterLine => ({ speaker, text });

/** A tiny, complete example of the reply shape (one entry per list). */
const SHAPE_EXAMPLE = {
  greetings: [[L('crew', '...'), L('rook', '...'), L('crew', '...'), L('rook', '...')]],
  hitTaunts: ['...'],
  crewDefeat: [[L('crew', '...'), L('rook', '...')]],
  bossIntro: [L('boss', '...'), L('rook', '...'), L('boss', '...'), L('rook', '...')],
  bossEnrage: [L('boss', '...'), L('rook', '...')],
  victory: '...',
};

/** Build the user prompt, including how the player did so far. */
export function buildBanterPrompt(stats: RunStats): string {
  const hits = Object.entries(stats.hitsByLevel)
    .map(([level, n]) => `${level}: lost ${n} heart${n === 1 ? '' : 's'}`)
    .join('; ');

  return [
    'The player reaches the traitors\' fortress (the final level).',
    `Run so far: ${stats.coins} coins collected, score ${stats.score}, ${stats.lives} hearts left.`,
    hits ? `Struggles so far: ${hits}. Tease him about these.` : 'He has not been hurt yet. The crew is nervous about that.',
    '',
    'Speakers: "crew" = a spear-carrying traitor from Rook\'s old crew, "rook" = Captain Rook, "boss" = the Brute, Fang\'s huge club-wielding enforcer guarding the treasure.',
    '',
    'Sections:',
    '- greetings: 3 exchanges. Each exchange is an array of 4 lines: crew, rook, crew, rook. The crew is shocked the captain is alive.',
    '- hitTaunts: 4 plain strings. A crewman gloats after hurting Rook.',
    '- crewDefeat: 3 exchanges. Each exchange is an array of 2 lines: crew (beaten, begging or bitter), then rook.',
    '- bossIntro: one array of 4 lines: boss, rook, boss, rook.',
    '- bossEnrage: one array of 2 lines: boss (furious at half health), then rook.',
    '- victory: one plain string, Rook after the Brute falls.',
    '',
    'Use exactly this structure (example values; write your own, new lines):',
    JSON.stringify(SHAPE_EXAMPLE),
  ].join('\n');
}

/* ------------------------------------------------------------ validation */

/** Words that never go in a speech bubble, whatever the model says. */
const BLOCKED = [
  'fuck\\w*', 'shit\\w*', 'bitch\\w*', 'bastards?', 'damn\\w*', 'hell', 'crap\\w*', 'piss\\w*', 'dicks?',
  'cocks?', 'ass', 'asses', 'asshole\\w*', 'sluts?', 'whores?', 'retard\\w*', 'rap(?:e|ed|es|ing|ist)',
  'kill\\s+yourself', 'suicide', 'nazis?',
];
/** Whole words only, so "shell", "hello" and "passage" are fine. */
const BLOCKED_RE = new RegExp(`\\b(?:${BLOCKED.join('|')})\\b`, 'i');

/**
 * Clean one line of dialogue, or return null if it cannot be shown.
 * Strips wrapping quotes and speaker prefixes ("Rook: ..."), collapses
 * whitespace, then enforces length and the word filter.
 */
export function cleanLine(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let text = value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/^(crew|rook|boss|captain|brute)\s*:\s*/i, '')
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .trim();
  if (text.length === 0 || text.length > LINE_LIMITS.maxChars) return null;
  if (text.split(/\s+/).length > LINE_LIMITS.maxWords) return null;
  if (BLOCKED_RE.test(text)) return null;
  if (/[<>{}[\]\\`]/.test(text)) return null;
  // Normalise curly apostrophes so the bubble font renders them.
  text = text.replace(/[‘’]/g, "'");
  return text;
}

function cleanSpeaker(value: unknown): Speaker | null {
  return value === 'crew' || value === 'rook' || value === 'boss' ? value : null;
}

/** A list of lines with the exact speaker order given, or null. */
export function cleanExchange(value: unknown, order: Speaker[]): Exchange | null {
  if (!Array.isArray(value) || value.length !== order.length) return null;
  const out: Exchange = [];
  for (let i = 0; i < order.length; i++) {
    const raw = value[i] as { speaker?: unknown; text?: unknown } | null;
    if (!raw || typeof raw !== 'object') return null;
    const speaker = cleanSpeaker(raw.speaker);
    const text = cleanLine(raw.text);
    if (speaker !== order[i] || !text) return null;
    out.push({ speaker, text });
  }
  return out;
}

/** `[[a, b]]` → `[a, b]`: a single exchange wrapped in one list too many. */
function unwrap(value: unknown): unknown {
  return Array.isArray(value) && value.length === 1 && Array.isArray(value[0]) ? value[0] : value;
}

/** A line given either as a plain string or as `{ text }`. */
function textOf(value: unknown): unknown {
  return value && typeof value === 'object' && 'text' in value ? (value as { text: unknown }).text : value;
}

/**
 * Keep every valid exchange; null if fewer than `min` survive.
 * Small models sometimes flatten the list of exchanges into one long list
 * of lines, so a flat list is cut back into exchanges of the right size.
 */
function cleanExchanges(value: unknown, order: Speaker[], min: number): Exchange[] | null {
  if (!Array.isArray(value)) return null;
  const flat = value.length > 0 && value.every((entry) => entry && typeof entry === 'object' && !Array.isArray(entry));
  const groups: unknown[] = [];
  if (flat) {
    for (let i = 0; i + order.length <= value.length; i += order.length) groups.push(value.slice(i, i + order.length));
  } else {
    groups.push(...value);
  }
  const list = groups.map((entry) => cleanExchange(entry, order)).filter((e): e is Exchange => e !== null);
  return list.length >= min ? list.slice(0, 6) : null;
}

function cleanStrings(value: unknown, min: number): string[] | null {
  if (!Array.isArray(value)) return null;
  const list = value.map((entry) => cleanLine(textOf(entry))).filter((s): s is string => s !== null);
  return list.length >= min ? list.slice(0, 8) : null;
}

export interface SanitizedBanter {
  script: BanterScript;
  /** Sections that came from the model (the rest are hand-written). */
  aiSections: BanterSection[];
}

/**
 * Turn an untrusted model reply into a script that is always safe to play.
 * Each section is checked on its own; anything invalid falls back to the
 * hand-written version of that section.
 */
export function sanitizeBanter(value: unknown): SanitizedBanter {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const script: BanterScript = JSON.parse(JSON.stringify(FALLBACK_BANTER)) as BanterScript;
  const aiSections: BanterSection[] = [];

  const greetings = cleanExchanges(raw.greetings, ['crew', 'rook', 'crew', 'rook'], 2);
  if (greetings) {
    script.greetings = greetings;
    aiSections.push('greetings');
  }
  const hitTaunts = cleanStrings(raw.hitTaunts, 2);
  if (hitTaunts) {
    script.hitTaunts = hitTaunts;
    aiSections.push('hitTaunts');
  }
  const crewDefeat = cleanExchanges(raw.crewDefeat, ['crew', 'rook'], 2);
  if (crewDefeat) {
    script.crewDefeat = crewDefeat;
    aiSections.push('crewDefeat');
  }
  const bossIntro = cleanExchange(unwrap(raw.bossIntro), ['boss', 'rook', 'boss', 'rook']);
  if (bossIntro) {
    script.bossIntro = bossIntro;
    aiSections.push('bossIntro');
  }
  const bossEnrage = cleanExchange(unwrap(raw.bossEnrage), ['boss', 'rook']);
  if (bossEnrage) {
    script.bossEnrage = bossEnrage;
    aiSections.push('bossEnrage');
  }
  const victory = cleanLine(textOf(raw.victory));
  if (victory) {
    script.victory = victory;
    aiSections.push('victory');
  }

  return { script, aiSections };
}

/** The AI counts as "on" once the main section (greetings) came from it. */
export function isAiScript(result: SanitizedBanter): boolean {
  return result.aiSections.includes('greetings');
}
