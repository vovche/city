import { expect, test } from 'bun:test';
import { createForce, type ForceFrame } from '../../src/police/force';
import type { Officer } from '../../src/render/pedestrian-officers';

const fake = () => {
  const alive = new Set<Officer>();
  const force = createForce({
    add(_seed, x, z) {
      const officer: Officer = {
        id: alive.size,
        x,
        y: 0,
        z,
        down: () => false,
        patrol: () => {},
        walkTo: () => {},
        stand: () => {},
        place: () => {},
        yaw: 0,
        act: () => {},
        remove: () => void alive.delete(officer),
      };
      alive.add(officer);
      return officer;
    },
    clear: () => true,
    wet: () => false,
    barred: () => false,
    way: () => null,
    random: () => 0.9,
  });
  return { force, alive };
};
const frame = (stars: number): ForceFrame => ({
  dt: 1,
  player: { x: 100, z: 100 },
  lastKnown: stars ? { x: 100, z: 100 } : null,
  stars,
  centre: { x: 100, z: 100 },
});

test('one officer on the beat, one more for every two stars, none left behind', () => {
  const { force, alive } = fake();
  for (let i = 0; i < 5; i++) force.update(frame(0));
  expect(alive.size).toBe(1);
  for (let i = 0; i < 10; i++) force.update(frame(3));
  expect(alive.size).toBe(3);
  force.update(frame(0));
  expect(alive.size).toBe(1);
  force.clearAll();
  expect(alive.size).toBe(0);
});
