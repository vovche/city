import { expect, test } from 'bun:test';
import site from '../../../world/cities/kamianets/map/site.json';
import {
  byLan,
  crossLan,
  hitsLan,
  LAN,
  lanBottom,
  lanDeck,
  lanPlace,
} from '../../src/drive/strimka-lan';

const MIDDLE = 206.5;
const at = (along: number, west: number, y: number) => ({ ...byLan(along, west), y });
const hits = (along: number, west: number, y: number) => {
  const { x, z } = byLan(along, west);
  return hitsLan(x, z, y, y + 2.5, 1);
};

test('the legs and the columns are those of the map', () => {
  const bridge = site.bridges.find(({ name }) => name === 'Стрімка лань')!;
  expect(bridge.legsM).toEqual([...LAN.legsM]);
  expect(bridge.columnsM).toEqual([...LAN.columnsM]);
});

test('a place by the bridge goes there and back', () => {
  const { x, z } = byLan(MIDDLE, 40);
  expect(lanPlace(x, z).along).toBeCloseTo(MIDDLE, 6);
  expect(lanPlace(x, z).west).toBeCloseTo(40, 6);
  // The numbers the map agent measured in the game.
  expect(byLan(MIDDLE, 0).x).toBeCloseTo(298.2, 0);
  expect(lanDeck(MIDDLE)).toBeCloseTo(46.7, 0);
  expect(lanBottom(MIDDLE)).toBeCloseTo(43.5, 0);
});

test('under the girders between the legs counts; over, beside and far round do not', () => {
  const pass = (along: number, y: number) => crossLan(at(along, -5, y), at(along, 5, y));
  expect(pass(MIDDLE, 20)).toBe('under');
  expect(pass(MIDDLE, lanBottom(MIDDLE) - 1)).toBe('under');
  expect(pass(MIDDLE, 60)).toBe('over');
  // Beside the legs, over the slopes, and past both ends of the bridge.
  expect(pass(100, 30)).toBe('beside');
  expect(pass(310, 20)).toBe('beside');
  expect(pass(-20, 20)).toBe('beside');
  expect(pass(400, 20)).toBe('beside');
  expect(crossLan(at(MIDDLE, -50, 20), at(MIDDLE, -5, 20))).toBeNull();
});

test('the girders, the legs and the columns stop a glider, the air between them does not', () => {
  expect(hits(MIDDLE, 0, 20)).toBe(false);
  expect(hits(MIDDLE, 0, lanBottom(MIDDLE) - 1)).toBe(true);
  expect(hits(MIDDLE, 0, lanDeck(MIDDLE) + 0.1)).toBe(false);
  // A leg: under its top, and lower down nearer to the bank.
  expect(hits(LAN.legsM[0], LAN.off, 42)).toBe(true);
  expect(hits(115, LAN.off, 37)).toBe(true);
  expect(hits(LAN.legsM[0], LAN.off, 20)).toBe(false);
  expect(hits(LAN.legsM[0], 0, 40)).toBe(false);
  expect(hits(LAN.columnsM[3], -LAN.off, 42)).toBe(true);
});
