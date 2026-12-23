// What a crowd refresh costs where nobody can be placed, and that a failed one changes nothing.
import { expect, test } from 'bun:test';
import type { CityCollision } from '../../src/drive/city-collision';
import { buildSidewalkNetwork, type PedestrianSurface } from '../../src/render/pedestrian-network';
import { createPedestrianSim } from '../../src/render/pedestrian-sim';
import { pickSidewalkSpawn, spawnCandidates } from '../../src/render/pedestrian-spawn';

const STEP_S = 1 / 60;
const collision = { walkHeight: () => 0, isClear: () => true } as unknown as CityCollision;
const surface = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: -500, z0: -500, cell: 10, n: 100, heights: [] },
  buildings: [],
  roads: [
    [
      'residential',
      [
        [0, 0],
        [100, 0],
      ],
    ],
  ],
  regionRoads: [],
} as unknown as PedestrianSurface;

test('without a free place the ground is searched once per refresh, not every frame', () => {
  let asked = 0;
  let walkable = false;
  const sim = createPedestrianSim(collision, surface, () => {
    asked++;
    return walkable;
  });
  sim.update(STEP_S, 50, 0, 0);
  const perRefresh = asked;
  const candidates = spawnCandidates(buildSidewalkNetwork(surface), 50, 0);
  expect(perRefresh).toBe(candidates.length);
  for (let i = 0; i < 60; i++) sim.update(STEP_S, 50, 0, 0);
  expect(asked).toBe(2 * perRefresh);
  // The ground arrives with its tile: people appear with the next refresh.
  walkable = true;
  for (let i = 0; i < 40; i++) sim.update(STEP_S, 50, 0, 0);
  expect(sim.count()).toBeGreaterThan(0);
});

test('people return at once after force(null)', () => {
  const sim = createPedestrianSim(collision, surface);
  sim.update(STEP_S, 50, 0, 0);
  const count = sim.count();
  sim.force(0);
  sim.update(STEP_S, 50, 0, 0);
  expect(sim.count()).toBe(0);
  sim.force(null);
  sim.update(STEP_S, 50, 0, 0);
  expect(sim.count()).toBe(count);
});

test('given candidates place people where the default ones do', () => {
  const network = buildSidewalkNetwork(surface);
  const candidates = spawnCandidates(network, 50, 0);
  const rng = () => 0.3;
  const args = [collision, network, [], 50, 0, 0, rng, undefined] as const;
  expect(pickSidewalkSpawn(...args, candidates)).toEqual(pickSidewalkSpawn(...args));
});
