import { expect, test } from 'bun:test';
import { createMood } from '../../src/render/pedestrian-behaviour';
import {
  fightChance,
  joinChance,
  MAX_JOINERS,
  resist,
} from '../../src/render/pedestrian-resistance';
import type { SimPed } from '../../src/render/pedestrian-sim';

const ped = (id: number, x = 0): SimPed =>
  ({ id, x, z: 0, mood: createMood(), deed: null, knock: null, brave: false }) as SimPed;

test('company gives courage, temper decides', () => {
  expect(fightChance(0.5, 0)).toBeLessThan(0.35);
  expect(fightChance(0.5, 4)).toBeGreaterThan(0.8);
  expect(fightChance(1, 0)).toBeGreaterThan(fightChance(0, 0));
  expect(joinChance(0, 0)).toBe(0);
});

test('bystanders join, but never children, old people, officers or more than a few', () => {
  const crowd = Array.from({ length: 40 }, (_, i) => ped(i + 2, 2));
  resist(ped(1), crowd, () => 'man');
  const joined = crowd.filter(p => p.deed !== null);
  expect(joined.length).toBe(MAX_JOINERS);
  expect(joined.every(p => p.brave && p.deed!.kind === 'guard')).toBe(true);
  for (const category of ['girl', 'boy', 'teenBoy', 'oldMan'] as const) {
    const others = Array.from({ length: 20 }, (_, i) => ped(i + 2, 2));
    resist(ped(1), others, () => category);
    expect(others.some(p => p.deed !== null)).toBe(false);
  }
  const officers = [Object.assign(ped(2, 2), { officer: true })];
  resist(ped(1), officers, () => 'man');
  expect(officers[0]!.deed).toBeNull();
});
