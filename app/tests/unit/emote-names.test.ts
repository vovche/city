import { expect, test } from 'bun:test';
import {
  decodeEmote,
  emoteByIndex,
  emoteIndex,
  encodeEmote,
  phraseText,
  QUICK_PHRASES,
} from '../../src/net/emote-names';
import { EMOTES } from '../../src/ui/emotes-panel';

// Same pattern as NAME in app/src/net/protocol.ts.
const PROTOCOL_NAME = /^[a-z][a-z0-9-]{0,23}$/i;

test('every emote round-trips through protocol-safe names and numeric indices', () => {
  const seen = new Set<string>();
  EMOTES.forEach((emote, i) => {
    const encoded = encodeEmote(emote.clip);
    expect(encoded).toMatch(PROTOCOL_NAME);
    expect(encoded).not.toContain('_');
    expect(seen.has(encoded)).toBeFalse();
    seen.add(encoded);
    expect(decodeEmote(encoded)).toBe(emote.clip);
    expect(emoteIndex(emote.clip)).toBe(i + 1);
    expect(emoteByIndex(i + 1)).toBe(emote.clip);
  });
});

test('decodeEmote rejects unknown clips, raw underscores, and wrong casing', () => {
  const bad = [
    '',
    'dance_salsa',
    'WAVE',
    'eat-bite',
    'hit-front',
    'ladder-climb',
    'sit-bench',
    'unknown-move',
    '__proto__',
    'toString',
  ];
  for (const name of bad) expect(decodeEmote(name)).toBeNull();
});

test('emoteIndex and emoteByIndex reject unknown or invalid values', () => {
  expect(emoteIndex('eat_bite')).toBe(0);
  expect(emoteIndex('ladder_climb')).toBe(0);
  for (const index of [0, -1, 1.5, NaN, Infinity, EMOTES.length + 1]) {
    expect(emoteByIndex(index)).toBeNull();
  }
});

test('quick phrases are non-empty Ukrainian strings and phraseText validates bounds', () => {
  expect(QUICK_PHRASES.length).toBeGreaterThanOrEqual(4);
  expect(QUICK_PHRASES.length).toBeLessThanOrEqual(100);
  QUICK_PHRASES.forEach((text, index) => {
    expect(text.trim().length).toBeGreaterThan(0);
    expect(phraseText(index)).toBe(text);
  });
  for (const n of [-1, 1.5, NaN, Infinity, QUICK_PHRASES.length, 99]) {
    expect(phraseText(n)).toBeNull();
  }
});
