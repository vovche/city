// The modern cars modelled in code: their real sizes, roles, and what sets them apart in the game.
import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { handlingOf, isElectric } from '../../src/drive/handling';
import { isOffroadModel } from '../../src/drive/traction';
import { doorOf } from '../../src/traffic/car-doors';
import {
  assignTrafficModels,
  movingFleet,
  carModelForFleet,
  carModelForParked,
  HERO_CAR_MODEL,
  parkedScale,
  parseCarManifest,
} from '../../src/traffic/car-catalog';
import { carDimensions } from '../../src/traffic/car-model';

const root = resolve(import.meta.dir, '../../public/assets/cars');
const specs = parseCarManifest(await Bun.file(`${root}/manifest.json`).json())!;
const spec = (id: string) => specs.find(known => known.id === id)!;

/** Published length and height, m (the Jimny with its spare wheel). */
const REAL: Record<string, readonly [number, number]> = {
  jetta: [4.64, 1.45],
  inster: [3.83, 1.58],
  enyaq: [4.65, 1.62],
  jimny: [3.65, 1.72],
  microlino: [2.52, 1.5],
  smart: [2.7, 1.56],
  'octavia-combi': [4.67, 1.47],
  'passat-b3': [4.58, 1.43],
};

describe('modern cars', () => {
  test.each(Object.entries(REAL))('%s has its real size', (id, [length, height]) => {
    expect(Math.abs(spec(id).length - length)).toBeLessThan(0.1);
    expect(Math.abs(spec(id).height - height)).toBeLessThan(0.08);
  });

  test('the player’s Jetta is nowhere else in the town', () => {
    expect(HERO_CAR_MODEL).toBe('jetta');
    expect(spec('jetta').role).toBe('hero');
    const traffic = assignTrafficModels(Array<string>(500).fill('residential'), specs);
    expect(traffic).not.toContain('jetta');
    for (let i = 0; i < 500; i++) {
      expect(carModelForParked(specs, i, 4.6, 1.8)!.id).not.toBe('jetta');
      for (const kind of ['sedan', 'hatchback', 'van'] as const)
        expect(carModelForFleet(specs, kind, i)!.id).not.toBe('jetta');
    }
  });

  test('ordinary patrols scale with traffic density without replacing buses', () => {
    const kinds = Array.from({ length: 60 }, (_, i) => (i < 16 ? 'primary' : 'residential'));
    const cars = movingFleet(kinds, specs);
    const patrols = (count: number) =>
      cars.slice(0, count).filter(id => spec(id).role === 'police');
    expect(patrols(16)).toEqual(['police-duster']);
    expect(patrols(36)).toEqual(['police-duster', 'police-corolla']);
    expect(patrols(60)).toHaveLength(3);
    expect(cars.filter(id => spec(id).role === 'bus')).toHaveLength(2);
    expect(
      movingFleet(
        kinds,
        specs.filter(s => s.role !== 'police'),
      ),
    ).toEqual(assignTrafficModels(kinds, specs));
  });

  test('modern cars are a minority in traffic, and all of them appear', () => {
    const traffic = assignTrafficModels(Array<string>(2000).fill('residential'), specs);
    const modern = Object.keys(REAL).filter(id => id !== 'jetta');
    for (const id of modern) expect(traffic).toContain(id);
    const share = traffic.filter(id => modern.includes(id)).length / traffic.length;
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(0.45);
  });

  test('the smallest cars stand at the kerb in their own size', () => {
    const parked = Array.from({ length: 1000 }, (_, i) => carModelForParked(specs, i, 4.2, 1.7)!);
    const tiny = parked.filter(({ id }) => id === 'smart' || id === 'microlino');
    expect(tiny.length).toBeGreaterThan(10);
    expect(tiny.length).toBeLessThan(100);
    expect(parkedScale(spec('smart'), 4.2, 1.7)).toEqual({ x: 1, y: 1, z: 1 });
    expect(carDimensions('hatchback', 'microlino').length).toBeCloseTo(2.52, 2);
  });

  test('each drives as its kind of car', () => {
    expect(handlingOf('microlino').top).toBeLessThan(handlingOf('smart').top);
    expect(handlingOf('smart').turn).toBeGreaterThan(handlingOf('enyaq').turn);
    expect(isOffroadModel('jimny')).toBe(true);
    expect(['enyaq', 'inster', 'microlino'].every(isElectric)).toBe(true);
    expect(isElectric('jetta')).toBe(false);
    expect(doorOf('jetta')).not.toBeNull();
    expect(doorOf('microlino')?.cabin).toBe('front');
  });
});
