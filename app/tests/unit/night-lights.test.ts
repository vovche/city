import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createCarLights } from '../../src/render/city/night/car-lights';
import { findLights, LIGHT_KIND } from '../../src/render/city/night/light-sites';
import {
  mirrored,
  STREAK_FLOATS,
  STREAK_PLACES,
  writeStreaks,
} from '../../src/render/city/night/streaks';
import {
  createTownLights,
  HALO_FLOATS,
  lightDiscs,
  lightHalos,
} from '../../src/render/city/night/town-lights';
import { fallenLights, setLampDown } from '../../src/render/lamps/lamp-sites';
import { BEAM_FLOATS, DISC_FLOATS, MOST_BEAMS } from '../../src/render/light/lamp-map';

/** An upright box as a triangle soup of one material. */
function box(material: string, x: number, y: number, z: number, size: readonly number[]) {
  const [w, h, d] = size as [number, number, number];
  const positions = new Float32Array(
    [0, 1, 2, 3, 4, 5, 6, 7].flatMap(i => [
      x + ((i & 1) - 0.5) * w,
      y + ((i >> 1) & 1) * h,
      z + (((i >> 2) & 1) - 0.5) * d,
    ]),
  );
  const indices = [0, 1, 2, 1, 3, 2, 4, 6, 5, 5, 6, 7, 0, 2, 4, 2, 6, 4];
  return { material, positions, indices };
}
const pole = (x: number) => box('pole_concrete', x, 20, 0, [0.22, 8.5, 0.24]);
const head = (x: number, z = 0) => box('lamp_head', x, 26.8, z, [1.1, 0.15, 0.3]);

test('poles carry an old lamp where the package has none, a head on a post is a white one', () => {
  const lights = findLights([pole(0), pole(36), pole(72), head(200)]);
  const lamps = lights.filter(({ kind }) => kind === LIGHT_KIND.lamp);
  expect(lamps.map(({ x, white }) => [Math.round(x), white])).toEqual([
    [200, 1],
    [0, 0],
    [36, 0],
    [72, 0],
  ]);
  expect(lamps[1]!.y).toBeCloseTo(28.1, 1);
});

test('a package with heads on its poles gets no second lamps', () => {
  const lights = findLights([pole(0), pole(36), head(1.5), head(37.5)]);
  expect(lights.map(({ white }) => white)).toEqual([0, 0]);
  expect(lights.length).toBe(2);
});

test('boards, shelters and signals shine once each', () => {
  const lights = findLights([
    box('shop_sign', 5, 3, 0, [4, 0.6, 0.1]),
    box('shop_sign', 5.2, 3, 0.1, [3.8, 0.5, 0.05]),
    box('bus_shelter', 50, 0, 0, [4, 0.1, 1.5]),
    box('traffic_amber', 90, 4, 0, [0.1, 0.1, 0.02]),
  ]);
  expect(lights.map(({ kind }) => kind).sort()).toEqual([1, 2, 3]);
  // A signal lights nothing, but is seen.
  expect(lightDiscs(lights).length).toBe(2 * DISC_FLOATS);
  expect(lightHalos(lights).length).toBe(2 * HALO_FLOATS);
});

test('a coarse tile without posts keeps the lamps it had, a fallen lamp is dark', () => {
  const town = createTownLights();
  town.setTile('a', findLights([head(0), head(50)]));
  const { revision } = town;
  town.setTile('a', []);
  town.setTile('a', null);
  expect(town.revision).toBe(revision);
  expect(town.list(() => false).length).toBe(2);
  expect(town.list(x => x < 10).map(({ x }) => Math.round(x))).toEqual([50]);
});

test('a pole that a car knocked over takes its pool and its halo along until it stands again', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const fallen = fallenLights(scene);
  const town = createTownLights();
  town.setTile('a', findLights([pole(0), pole(36)]));
  const shining = () => town.list(fallen.hides);
  setLampDown(scene, 'pole-36', [{ x: 36, y: 24, z: 0 }]);
  expect(fallen.revision).toBe(1);
  expect(lightDiscs(shining()).length).toBe(DISC_FLOATS);
  expect(lightHalos(shining()).length).toBe(HALO_FLOATS);
  setLampDown(scene, 'pole-36', null);
  expect(fallen.revision).toBe(2);
  expect(shining().length).toBe(2);
  engine.dispose();
});

test('the nearest cars light the road, ahead of their front', () => {
  const lights = createCarLights();
  lights.begin({ x: 0, z: 0 });
  for (let i = 40; i > 0; i--)
    lights.add({ x: 0, y: 0, z: -i * 10, yaw: 0, length: 4, width: 1.8 }, true);
  expect(lights.beamCount).toBe(MOST_BEAMS);
  const fronts = Array.from({ length: MOST_BEAMS }, (_, i) => lights.beams[i * BEAM_FLOATS + 1]!);
  expect(Math.max(...fronts)).toBeCloseTo(-12, 4);
  expect(Math.min(...fronts)).toBeCloseTo(-10 * MOST_BEAMS - 2, 4);
  // They look away: only their two red lamps are seen.
  expect(lights.halos[4]!).toBeGreaterThan(lights.halos[5]! * 5);
});

test('a wet road mirrors sharper than a dry one, a lawn not at all', () => {
  const at = (a: number, wet: number) => mirrored(a, 7, 60 - a, 1.6, wet);
  const mirrorPoint = (60 * 7) / 8.6;
  expect(at(mirrorPoint, 1)).toBeGreaterThan(at(mirrorPoint, 0));
  expect(at(5, 1) / at(mirrorPoint, 1)).toBeLessThan(at(5, 0) / at(mirrorPoint, 0));

  const out = new Float32Array(STREAK_PLACES * 2 * STREAK_FLOATS);
  const lamp = { x: 0, y: 7, z: -60, colour: [1, 0.5, 0.2] as const, power: 1 };
  const eye = { x: 0, y: 1.6, z: 0 };
  const ribbons = (mirror: number) =>
    writeStreaks([lamp], 1, eye, { heightAt: () => 0, mirrorAt: () => mirror }, 1, out);
  expect(ribbons(0)).toBe(0);
  expect(ribbons(1)).toBe(1);
  // Dark at both ends, red strongest.
  expect(out[4]).toBe(0);
  expect(Math.max(...out.filter((_, i) => i % STREAK_FLOATS === 4))).toBeGreaterThan(0.05);
});
