import { describe, expect, test } from 'bun:test';
import {
  assignTrafficModels,
  carModelForFleet,
  carModelForParked,
  hashIndex,
  parseCarManifest,
  parkedScale,
  type CarModelSpec,
} from '../../src/traffic/car-catalog';

const SHA = 'a'.repeat(64);
const spec = (
  id: string,
  kind: CarModelSpec['kind'],
  role: CarModelSpec['role'],
  length: number,
  width: number,
): CarModelSpec => ({
  id,
  name: id,
  file: `${id}.glb`,
  kind,
  role,
  length,
  width,
  height: 1.45,
  triangles: 3800,
  bytes: 400_000,
  sha256: SHA,
  credits: 'CC BY 4.0',
});

const SPECS: CarModelSpec[] = [
  spec('vaz2107', 'sedan', 'car', 4.145, 1.5),
  spec('vaz2101', 'sedan', 'car', 4.073, 1.5),
  spec('vaz2104', 'sedan', 'car', 4.505, 1.65),
  spec('samara', 'hatchback', 'car', 4.006, 1.46),
  spec('tavria', 'hatchback', 'car', 3.709, 1.4),
  spec('nexia', 'sedan', 'car', 4.482, 1.65),
  spec('octavia', 'sedan', 'car', 4.511, 1.7),
  spec('bogdan', 'van', 'bus', 9.5, 2.3),
  spec('gazelle', 'van', 'bus', 5.5, 2.0),
];

describe('car manifest parser', () => {
  test('accepts a well-formed manifest and skips malformed rows', () => {
    const manifest = parseCarManifest({
      models: [
        {
          id: 'ok',
          name: 'OK',
          file: 'ok.glb',
          kind: 'sedan',
          role: 'car',
          length: 4.1,
          width: 1.6,
          height: 1.4,
          triangles: 3900,
          bytes: 500_000,
          sha256: SHA,
          credits: 'Author, CC BY 4.0',
        },
        { id: 'bad', file: 'x.glb' },
        {
          id: 'bad-hash',
          name: 'Bad',
          file: 'bad.glb',
          kind: 'sedan',
          role: 'car',
          length: 4,
          width: 1.6,
          height: 1.4,
          triangles: 100,
          bytes: 100,
          sha256: 'not-a-sha',
          credits: 'x',
        },
        {
          id: 'ok',
          name: 'Duplicate',
          file: 'dup.glb',
          kind: 'sedan',
          role: 'car',
          length: 4,
          width: 1.6,
          height: 1.4,
          triangles: 100,
          bytes: 100,
          sha256: SHA,
          credits: 'x',
        },
      ],
    });
    expect(manifest).not.toBeNull();
    expect(manifest!.map(m => m.id)).toEqual(['ok']);
    expect(parseCarManifest(null)).toBeNull();
    expect(parseCarManifest({ models: [] })).toBeNull();
    expect(parseCarManifest({ models: 'nope' })).toBeNull();
  });
});

describe('traffic and bus assignment', () => {
  test('buses appear only on main roads and at most two are promoted', () => {
    const kinds = ['residential', 'primary', 'residential', 'primary', 'tertiary'];
    const models = assignTrafficModels(kinds, SPECS);
    expect(models).toHaveLength(kinds.length);
    const busIds = new Set(['bogdan', 'gazelle']);
    const buses = models.filter(id => busIds.has(id));
    expect(buses).toHaveLength(2);
    for (let i = 0; i < models.length; i++) {
      if (busIds.has(models[i]!)) expect(kinds[i]).not.toBe('residential');
    }
    expect(assignTrafficModels(kinds, SPECS)).toEqual(models);
  });

  test('buses only use main-road cars inside the detailed city', () => {
    const kinds = ['primary', 'primary', 'primary', 'primary'];
    const inCity = [false, true, false, true, false];
    const models = assignTrafficModels(kinds, SPECS, inCity);
    const busIds = new Set(['bogdan', 'gazelle']);
    const buses = models.map((id, i) => ({ id, i })).filter(m => busIds.has(m.id));
    expect(buses).toHaveLength(2);
    for (const bus of buses) expect(bus.i === 1 || bus.i === 3).toBe(true);
  });

  test('a road network without main roads gets no buses', () => {
    const models = assignTrafficModels(['residential', 'living_street'], SPECS);
    expect(models.every(id => !['bogdan', 'gazelle'].includes(id))).toBe(true);
  });
});

describe('parked model choice and scale', () => {
  test('fits a small hatch row with hatchback models and a van row with large ones', () => {
    for (let i = 0; i < 30; i++) {
      const small = carModelForParked(SPECS, i, 3.92, 1.68)!;
      expect(['samara', 'tavria', 'vaz2101', 'vaz2107']).toContain(small.id);
      const large = carModelForParked(SPECS, i, 4.92, 1.92)!;
      expect(large.role === 'car' || large.id === 'gazelle').toBe(true);
      expect(large.length).toBeGreaterThanOrEqual(4.0);
    }
  });

  test('parked scale maps the model onto the row footprint', () => {
    const octavia = SPECS.find(s => s.id === 'octavia')!;
    const scale = parkedScale(octavia, 4.92, 1.92);
    expect(octavia.length * scale.z).toBeCloseTo(4.92, 5);
    expect(octavia.width * scale.x).toBeCloseTo(1.92, 5);
    expect(scale.y).toBeGreaterThan(0.8);
    expect(scale.y).toBeLessThanOrEqual(1.25);
  });

  test('deterministic across calls by index hash', () => {
    expect(hashIndex(42)).toBe(hashIndex(42));
    expect(carModelForParked(SPECS, 42, 4.52, 1.78)!.id).toBe(
      carModelForParked(SPECS, 42, 4.52, 1.78)!.id,
    );
  });
});

describe('drivable fleet choices', () => {
  test('sedans, hatchbacks and vans map to licensed models', () => {
    expect(carModelForFleet(SPECS, 'sedan', 0)!.id).toBe('vaz2107');
    expect(carModelForFleet(SPECS, 'sedan', 1)!.id).toBe('vaz2101');
    expect(carModelForFleet(SPECS, 'hatchback', 0)!.id).toBe('samara');
    expect(carModelForFleet(SPECS, 'hatchback', 1)!.id).toBe('tavria');
    expect(carModelForFleet(SPECS, 'van', 0)!.id).toBe('gazelle');
    expect(carModelForFleet([], 'sedan', 0)).toBeNull();
  });
});
