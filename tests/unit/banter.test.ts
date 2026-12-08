import { describe, expect, it } from 'vitest';
import {
  FALLBACK_BANTER,
  buildBanterPrompt,
  cleanExchange,
  cleanLine,
  isAiScript,
  sanitizeBanter,
} from '@/ai/banter';

const goodReply = {
  greetings: [
    [
      { speaker: 'crew', text: 'Captain?! You were shark food!' },
      { speaker: 'rook', text: 'The sharks spat me out. Like you will.' },
      { speaker: 'crew', text: 'Fang will have your hide!' },
      { speaker: 'rook', text: 'Fang can queue behind you.' },
    ],
    [
      { speaker: 'crew', text: 'Ghost! A ghost in a hat!' },
      { speaker: 'rook', text: 'A ghost with a sword, Bones.' },
      { speaker: 'crew', text: 'I always said you were too stubborn to drown.' },
      { speaker: 'rook', text: 'For once you were right.' },
    ],
  ],
  hitTaunts: ['Got you, old man!', 'Still slow, Captain!'],
  crewDefeat: [
    [
      { speaker: 'crew', text: 'Mercy!' },
      { speaker: 'rook', text: 'Ask Fang for mercy.' },
    ],
    [
      { speaker: 'crew', text: 'I take it back!' },
      { speaker: 'rook', text: 'Too late, matey.' },
    ],
  ],
  bossIntro: [
    { speaker: 'boss', text: 'You shall not pass.' },
    { speaker: 'rook', text: 'Watch me.' },
    { speaker: 'boss', text: 'Club meets captain!' },
    { speaker: 'rook', text: 'Captain meets club. Then floor.' },
  ],
  bossEnrage: [
    { speaker: 'boss', text: 'Now I am angry!' },
    { speaker: 'rook', text: 'You were always angry.' },
  ],
  victory: 'Gold back, crew tied. Not a bad day.',
};

describe('cleanLine', () => {
  it('keeps a short line and strips quotes and speaker prefixes', () => {
    expect(cleanLine('"Ahoy, Captain!"')).toBe('Ahoy, Captain!');
    expect(cleanLine('Rook: Out of my way.')).toBe('Out of my way.');
    expect(cleanLine('  two\n lines  ')).toBe('two lines');
  });

  it('rejects empty, long, non-string and markup lines', () => {
    expect(cleanLine('')).toBeNull();
    expect(cleanLine(42)).toBeNull();
    expect(cleanLine(null)).toBeNull();
    expect(cleanLine('word '.repeat(20))).toBeNull();
    expect(cleanLine('x'.repeat(120))).toBeNull();
    expect(cleanLine('<script>alert(1)</script>')).toBeNull();
  });

  it('blocks swear words but not innocent words that contain them', () => {
    expect(cleanLine('What the hell, Captain')).toBeNull();
    expect(cleanLine('You damned traitor')).toBeNull();
    expect(cleanLine('Nice shell you found')).toBe('Nice shell you found');
    expect(cleanLine('Hello from the passage')).toBe('Hello from the passage');
  });
});

describe('cleanExchange', () => {
  it('requires the exact speaker order', () => {
    const ok = [
      { speaker: 'crew', text: 'A' },
      { speaker: 'rook', text: 'B' },
    ];
    expect(cleanExchange(ok, ['crew', 'rook'])).toEqual(ok);
    expect(cleanExchange(ok, ['rook', 'crew'])).toBeNull();
    expect(cleanExchange([ok[0]], ['crew', 'rook'])).toBeNull();
    expect(cleanExchange([{ speaker: 'parrot', text: 'Squawk' }, ok[1]], ['crew', 'rook'])).toBeNull();
  });
});

describe('sanitizeBanter', () => {
  it('uses every section of a good reply', () => {
    const result = sanitizeBanter(goodReply);
    expect(isAiScript(result)).toBe(true);
    expect(result.aiSections).toHaveLength(6);
    expect(result.script.victory).toBe(goodReply.victory);
  });

  it('falls back to hand-written banter for garbage', () => {
    for (const junk of [null, undefined, 'prose', 7, [], { greetings: 'nope' }]) {
      const result = sanitizeBanter(junk);
      expect(isAiScript(result)).toBe(false);
      expect(result.aiSections).toEqual([]);
      expect(result.script).toEqual(FALLBACK_BANTER);
    }
  });

  it('replaces only the broken sections', () => {
    const result = sanitizeBanter({ ...goodReply, bossIntro: [{ speaker: 'boss', text: 'too short' }], victory: '' });
    expect(result.aiSections).not.toContain('bossIntro');
    expect(result.aiSections).not.toContain('victory');
    expect(result.script.bossIntro).toEqual(FALLBACK_BANTER.bossIntro);
    expect(result.script.victory).toBe(FALLBACK_BANTER.victory);
    expect(result.script.greetings).toHaveLength(2);
  });

  it('repairs common model slips: flattened exchanges, nested single exchange, {text} strings', () => {
    const flatGreetings = goodReply.greetings.flat();
    const result = sanitizeBanter({
      ...goodReply,
      greetings: flatGreetings,
      bossIntro: [goodReply.bossIntro],
      hitTaunts: goodReply.hitTaunts.map((text) => ({ speaker: 'crew', text })),
      victory: { speaker: 'rook', text: goodReply.victory },
    });
    expect(result.aiSections).toHaveLength(6);
    expect(result.script.greetings).toEqual(goodReply.greetings);
    expect(result.script.bossIntro).toEqual(goodReply.bossIntro);
    expect(result.script.hitTaunts).toEqual(goodReply.hitTaunts);
    expect(result.script.victory).toBe(goodReply.victory);
  });

  it('never mutates the fallback', () => {
    const before = JSON.stringify(FALLBACK_BANTER);
    sanitizeBanter(goodReply);
    expect(JSON.stringify(FALLBACK_BANTER)).toBe(before);
  });
});

describe('FALLBACK_BANTER', () => {
  it('passes its own validation', () => {
    const result = sanitizeBanter(FALLBACK_BANTER);
    expect(result.aiSections).toHaveLength(6);
    expect(result.script).toEqual(FALLBACK_BANTER);
  });
});

describe('buildBanterPrompt', () => {
  it('mentions how the player struggled', () => {
    const prompt = buildBanterPrompt({ coins: 40, score: 900, lives: 2, hitsByLevel: { 'Open Sea': 3 } });
    expect(prompt).toContain('Open Sea: lost 3 hearts');
    expect(prompt).toContain('40 coins');
  });
});
