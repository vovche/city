import { expect, test } from 'bun:test';
import { OKHTYRKA, townOf } from '../../src/app/town';
import { MACHINES, machinesOf } from '../../src/drive/machines';
import okhtyrka from '../../src/drive/vending-spots.json';

const kamianets = townOf('?city=kamianets');
const spots = machinesOf(kamianets);

test('Okhtyrka keeps its own machines', () => {
  expect(MACHINES).toEqual(okhtyrka);
  expect(machinesOf(OKHTYRKA)).toEqual(okhtyrka);
});

test('Kamianets has food within a walk of its places', () => {
  expect(spots.length).toBe(8);
  const places = {
    fortress: [-751, 367],
    'town hall': [-100, 130],
    'Polskyi Rynok': [-20, 45],
    'Novoplanivskyi bridge': [314, -131],
    'Maidan Vidrodzhennia stop': [997, -144],
    'Hunska stop': [681, 136],
  };
  for (const [name, [x, z]] of Object.entries(places)) {
    const way = Math.min(...spots.map(m => Math.hypot(m.x - x!, m.z - z!)));
    expect(`${name} ${way < 85}`).toBe(`${name} true`);
  }
});

test('the machines of Kamianets lie apart and inside the detailed square', () => {
  for (const [i, a] of spots.entries()) {
    expect(Math.max(Math.abs(a.x), Math.abs(a.z))).toBeLessThan(kamianets.halfM);
    for (const b of spots.slice(i + 1))
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(50);
  }
});
