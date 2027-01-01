import { expect, test } from 'bun:test';
import { OKHTYRKA, townOf } from '../../src/app/town';
import { COVER_FRAGMENT } from '../../src/render/city/ground/ground-maps';
import {
  deckLevelGlsl,
  deckWalkGlsl,
  underDeckGlsl,
} from '../../src/render/city/ground/high-decks';
import { GROUND_FRAGMENT } from '../../src/render/city/shaders/ground-fragment';

test('a town that does not ask for it keeps the shaders as they are', () => {
  expect(OKHTYRKA.highDeckM).toBeUndefined();
  expect([deckLevelGlsl(), underDeckGlsl(), deckWalkGlsl()]).toEqual(['', '', '']);
  expect(COVER_FRAGMENT).not.toContain('cover.a');
  expect(GROUND_FRAGMENT).not.toContain('float deck');
  expect(GROUND_FRAGMENT).not.toContain('inside = 2.0');
});

test('only the ground far under a deck loses its edges', () => {
  const highM = townOf('?city=kamianets').highDeckM!;
  expect(highM).toBe(8);
  const number = (text: string, at: RegExp): number => Number(at.exec(text)![1]);
  const [cover, ground] = [deckLevelGlsl(highM), underDeckGlsl(highM)];
  // The same sums as in the two shaders, in the eight bits of the map.
  const sees = (deckY: number, groundY: number, share: number, eyeY: number): boolean => {
    const level =
      (deckY - eyeY - 300 + number(cover, /vPlace\.y \+ ([\d.]+)/)) /
      number(cover, /\/ ([\d.]+), 0\.0/);
    const bits = (v: number): number => Math.round(Math.min(Math.max(v, 0), 1) * 255) / 255;
    const step = number(ground, /a - ([\d.]+)/);
    const deck =
      Math.max(bits(share * Math.min(Math.max(level, 0), 1)) - step, 0) / (bits(share) + step);
    const [span, from] = [
      number(ground, /deck \* ([\d.]+)/),
      number(ground, /\+ (-[\d.]+) \+ uGround/),
    ];
    return deck * span + from + eyeY <= groundY + highM;
  };
  for (const eyeY of [0, 20, 48, 90])
    for (const share of [0.03, 0.1, 0.5, 1]) {
      expect(sees(20, 20, share, eyeY)).toBe(true); // a street and its roadside
      expect(sees(27, 20, share, eyeY)).toBe(true); // a street on a bank
      if (share >= 0.1) expect(sees(46, 0, share, eyeY)).toBe(false); // the valley under the bridge
    }
});

test('a pavement on a bridge has no lawn beside it, one on the ground keeps it', () => {
  const [, over, inside] = /vMore\.y > ([\d.]+)\) inside = ([\d.]+);/.exec(deckWalkGlsl(8))!;
  // The kerb lifts a pavement by a hand; the page keeps heights in steps of 25 cm.
  expect(Number(over)).toBeGreaterThan(0.25);
  expect(Number(over)).toBeLessThan(0.5);
  // As far from the lawn as slabs without one: see `slabs`.
  expect(Number(inside)).toBe(2);
});
