import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync, openSync, readSync, closeSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  LAYER_IDS,
  classifyMaterial,
  classifyMesh,
  type MeshLayerId,
} from '../../src/render/layer-families';

const PACKAGE = resolve(import.meta.dirname, '../../public/okhtyrka');
const FIXTURE = JSON.parse(
  readFileSync(resolve(import.meta.dirname, 'fixtures/cb-l1-materials.json'), 'utf8'),
) as string[];

/** Material names stored in the JSON chunk of a GLB, reading only its header and JSON. */
function glbMaterials(file: string): string[] {
  const fd = openSync(file, 'r');
  try {
    const head = Buffer.alloc(20);
    readSync(fd, head, 0, 20, 0);
    const json = Buffer.alloc(head.readUInt32LE(12));
    readSync(fd, json, 0, json.length, 20);
    const parsed = JSON.parse(json.toString('utf8')) as { materials?: { name?: string }[] };
    return (parsed.materials ?? []).flatMap(m => (m.name ? [m.name] : []));
  } finally {
    closeSync(fd);
  }
}

describe('CB-L1 layer families: baked materials', () => {
  test('the committed list of package materials is classified by explicit rules', () => {
    const unknown = FIXTURE.filter(name => classifyMaterial(name) === null);
    expect(unknown).toEqual([]);
  });

  test('every material of the package tiles (near and far) has exactly one layer', () => {
    if (!existsSync(PACKAGE)) return;
    const names = new Set<string>();
    for (const file of readdirSync(PACKAGE)) {
      if (!/^okhtyrka-\d+_\d+(-far)?\.glb$/.test(file)) continue;
      for (const name of glbMaterials(join(PACKAGE, file))) names.add(name);
    }
    expect(names.size).toBeGreaterThan(100);
    const unknown = [...names].filter(name => classifyMaterial(name) === null);
    expect(unknown).toEqual([]);
    const fixture = new Set(FIXTURE);
    expect([...names].filter(name => !fixture.has(name))).toEqual([]);
  });

  test('table examples', () => {
    const cases: [string, MeshLayerId][] = [
      ['roof_slate', 'buildings'],
      ['window_glass', 'buildings'],
      ['road_major', 'roads'],
      ['sidewalk', 'roads'],
      ['road_marking', 'roads'],
      ['bridge_pier', 'roads'],
      ['bump_yellow', 'roads'],
      ['water', 'water'],
      ['ground_grass_0', 'ground'],
      ['green_park', 'ground'],
      ['ground_sand', 'ground'],
      ['terrain', 'ground'],
      ['tree_canopy_b', 'trees'],
      ['fence_wood', 'fences'],
      ['gate_metal', 'fences'],
      ['lamp_pole', 'props'],
      ['traffic_red', 'props'],
      ['awning_red', 'props'],
      ['car_red', 'cars'],
      ['rail_ballast', 'rail'],
      ['station_concrete', 'rail'],
      ['train_loco', 'rail'],
    ];
    for (const [name, layer] of cases)
      expect([name, classifyMaterial(name)]).toEqual([name, layer]);
  });

  test('merged batch material names resolve to their source material', () => {
    expect(classifyMaterial('outdoor-batch/fence_metal/t1_2|plain|none|-')).toBe('fences');
    expect(classifyMaterial('outdoor-batch/[ground:zone]/ground_sand/t1_2|x')).toBe('ground');
    expect(classifyMaterial('tree_canopy/outdoor-batch/tree_canopy_b/k')).toBe('trees');
  });
});

describe('CB-L1 layer families: live systems', () => {
  const probe = (name: string, material = '', ancestors: string[] = []) =>
    classifyMesh({ name, materials: material ? [material] : [], ancestors })?.layer ?? null;

  test('volumetric trees, parked and traffic cars, pedestrians, crossings, heroes', () => {
    expect(probe('volumetric-trees/crown/oak/1_2', 'tree_foliage_oak')).toBe('trees');
    expect(probe('parked/octavia', 'cars/octavia')).toBe('cars');
    expect(probe('parked/far/sedan', 'parked/far-car')).toBe('cars');
    expect(probe('traffic/cars-nexia', 'cars/nexia')).toBe('cars');
    expect(probe('static/okhtyrka/parked-parts', 'outdoor-batch/car_red/k')).toBe('cars');
    expect(probe('ped-12-mesh', 'people-skin')).toBe('people');
    expect(probe('dynamic/crossing/arms1', 'dynamic/crossing-arm')).toBe('props');
    expect(probe('dynamic/crossing/lamps')).toBe('props');
    expect(probe('dynamic/train1/car2', 'dynamic/train')).toBe('rail');
    expect(probe('hero_lod_school-2', 'panel9_lod_school_2')).toBe('buildings');
    expect(probe('panel9_brick', 'school_brick', ['x', 'hero/school-2'])).toBe('buildings');
    expect(probe('static/asset/rizdva', 'train_roof')).toBe('buildings');
  });

  test('editor outlines and proxies follow the baked layer; shared selection paint does not', () => {
    for (const part of [
      'buildings',
      'hover',
      'added',
      'added-lines',
      'removed',
      'proxy-conflict',
      'proxy-moved',
      'proxy-roof',
    ])
      expect(probe(`edit/${part}`)).toBe('buildings');
    expect(probe('edit/roads')).toBe('roads');
    expect(probe('edit/tree')).toBe('trees');
    expect(probe('edit/fence')).toBe('fences');
    for (const part of ['danger', 'ghost', 'selected', 'selected-band'])
      expect(probe(`edit/${part}`)).toBeNull();
  });

  test('the player, effects and sky are not city meshes', () => {
    expect(probe('player-body', 'people-skin')).toBeNull();
    expect(probe('player-shots-bolt-1', 'player-shots-shot-1')).toBeNull();
    expect(probe('city-sky', 'city-sky-mat')).toBeNull();
    expect(probe('hero-car/sedan-1')).toBeNull();
  });

  test('unknown city material falls back to buildings and is flagged', () => {
    const verdict = classifyMesh({
      name: 'static/okhtyrka/mystery',
      materials: ['mystery'],
      ancestors: [],
    });
    expect(verdict).toEqual({ layer: 'buildings', known: false });
  });

  test('every layer id has a unique entry', () => {
    expect(new Set(LAYER_IDS).size).toBe(LAYER_IDS.length);
  });
});
