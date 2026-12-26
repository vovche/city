import { expect, test } from 'bun:test';
import type { CityCollision } from '../../src/drive/city-collision';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';
import { crowdAtHour, isMinor, mayLeaveUnseen } from '../../src/render/pedestrian-hours';
import type { PedestrianSurface } from '../../src/render/pedestrian-network';
import { createPedestrianSim, type PedestrianSim } from '../../src/render/pedestrian-sim';

const collision = { walkHeight: () => 0, isClear: () => true } as unknown as CityCollision;
const surface = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: -500, z0: -500, cell: 10, n: 100, heights: [] },
  buildings: [],
  roads: [-30, -10, 10, 30].map(z => [
    'residential',
    [
      [-200, z],
      [200, z],
    ],
  ]),
  regionRoads: [],
} as unknown as PedestrianSurface;

const minors = (sim: PedestrianSim): number =>
  [...sim.values()].filter(ped => isMinor(PEOPLE_VARIANTS[ped.variantId]!.category)).length;
const crowd = (hour: 'day' | 'night'): PedestrianSim => {
  const sim = createPedestrianSim(collision, surface, undefined, undefined, () => 60);
  sim.setHour(hour);
  sim.update(1 / 60, 0, 0, 0);
  return sim;
};

test('fewer people in the evening, fewer still at night', () => {
  expect(crowdAtHour(40, 'day')).toBe(40);
  expect(crowdAtHour(40, 'dusk')).toBeLessThan(40);
  expect(crowdAtHour(40, 'night')).toBeLessThan(crowdAtHour(40, 'dusk'));
});

test('a night crowd is smaller and has no children', () => {
  const day = crowd('day');
  const night = crowd('night');
  expect(night.count()).toBeLessThan(day.count());
  expect(minors(night)).toBe(0);
});

test('nobody leaves in view', () => {
  // yaw 0 looks to -z.
  expect(mayLeaveUnseen(0, -40, 0)).toBe(false);
  expect(mayLeaveUnseen(0, 40, 0)).toBe(true);
  expect(mayLeaveUnseen(0, 5, 0)).toBe(false);
});

test('when night falls those ahead stay until the viewer looks away', () => {
  const sim = crowd('day');
  const ahead = (): number[] =>
    [...sim.values()].filter(p => !mayLeaveUnseen(p.x, p.z, 0)).map(p => p.id);
  const seen = ahead();
  sim.setHour('night');
  for (let i = 0; i < 40; i++) sim.update(1 / 60, 0, 0, 0);
  for (const id of seen) expect(sim.get(id)).toBeDefined();
});
