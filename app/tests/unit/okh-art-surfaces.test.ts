import { afterEach, test, expect } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { classicSurfaces } from '../../src/render/classic-surfaces';
import { mergeOutdoorBatches } from '../../src/render/outdoor-batches';
import { installCityArt } from '../../src/render/okh-art/textures';
import { disableBellPlugins } from '../../src/render/shader-guard';
import { triangle } from './tile-binary-fixture';
import { makeTilePacket } from '../../src/render/tile-pack';
import { readBinaryTile } from '../../src/render/tile-binary';
import { planTileBatches } from '../../src/render/tile-batches';
import { importBinaryTile } from '../../src/render/tile-render';
import { citySurface, LAWN_NAMES } from '../../src/render/okh-art/surfaces';
import { bindCitySurface } from '../../src/render/okh-art/surface-plugin';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';

let engine: NullEngine;
afterEach(() => engine.dispose());

async function setup() {
  engine = new NullEngine();
  const scene = new Scene(engine);
  engine.getRenderingCanvas = () => ({}) as HTMLCanvasElement;
  const spec = { width: 4, height: 4, space: 'srgb', bc7: 'b', astc: 'a', webp: 'w' };
  const entry = { low: spec, medium: spec, high: spec, metres: 0.46 };
  const keys = [
    'mat-oxidised-chip-seal',
    'mat-cream-roughcast',
    'mat-ochre-scraped-render',
    '19-roof-fibre-cement',
    'mat-creosote-sleeper',
  ];
  const model = {
    title: 'test',
    lods: [
      {
        url: 'a.glb',
        triangles: 1,
        materials: { wall: keys[0] },
        lights: { day: keys[0], night: keys[0], dusk: keys[0] },
      },
    ],
  };
  const fetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      Response.json({
        version: 1,
        objects: { house: model, station: model },
        textures: Object.fromEntries(keys.map(k => [k, entry])),
      })) as unknown as typeof globalThis.fetch;
    const art = (await installCityArt(scene, 'low'))!;
    const watching = new Map<(t: Texture) => void, string>();
    art.watch = (k, apply) => {
      watching.set(apply, k);
      return () => watching.delete(apply);
    };
    return { scene, watching, art };
  } finally {
    globalThis.fetch = fetch;
  }
}

test('classic city pool subscribes once and follows quality changes even when frozen', async () => {
  const { scene, watching, art } = await setup();
  const sources = [0, 1].map(() => new PBRMaterial('region_road_minor', scene));
  for (const m of sources) CreateBox('static/okhtyrka/' + m.name, {}, scene).material = m;
  const converted = classicSurfaces(scene, sources, true);
  const material = converted.get(sources[0]!)!;
  expect(material).toBe(converted.get(sources[1]!)!);
  expect([...watching.values()]).toEqual(['mat-oxidised-chip-seal']);
  const plugin = material.pluginManager!.getPlugin('BellCitySurface')!;
  const binds: unknown[] = [];
  const ubo = {
    setTexture: (_: string, t: Texture) => binds.push(t),
    updateFloat4: (_: string, n: number) => binds.push(n),
  } as unknown as UniformBuffer;
  const bind = () => plugin.hardBindForSubMesh(ubo, scene, engine, null!);
  material.freeze();
  bind();
  expect(binds.at(-1)).toBe(0);
  for (const q of ['low', 'medium', 'high'] as const) {
    art.setQuality(q);
    const tex = new Texture(null, scene);
    for (const apply of watching.keys()) apply(tex);
    bind();
    expect(binds.slice(-2)).toEqual([tex, 0.46]);
  }
  expect(disableBellPlugins(material)).toBe(true);
  expect(material.pluginManager?.getPlugin('BellCitySurface')).toBeFalsy();
  material.dispose();
  expect(watching.size).toBe(0);
});

test('city merge preserves independent roles, merged binding, and replaceable proxies', async () => {
  const { scene, watching } = await setup();
  const meshes = [
    'region_wall_a',
    'region_wall_a',
    'region_wall_b',
    'region_wall_b',
    'region_wall_a',
    'region_wall_a',
  ].map((name, i) => {
    const mesh = CreateBox('static/okhtyrka/' + (i >= 4 ? 'nb3/house/' + i : name), {}, scene);
    mesh.material = new PBRMaterial(name, scene);
    return mesh;
  });
  const sources = meshes.map(m => m.material as PBRMaterial);
  const converted = classicSurfaces(scene, sources, true);
  for (const mesh of meshes) mesh.material = converted.get(mesh.material as PBRMaterial)!;
  const world = { staticMeshes: meshes, outdoorMeshes: meshes, outdoorRevision: 0 };
  expect(mergeOutdoorBatches(scene, world)).toMatchObject({ kept: 2, batches: 2, merged: 4 });
  for (const m of converted.values()) m.dispose();
  expect([...watching.values()].sort()).toEqual([
    'mat-cream-roughcast',
    'mat-ochre-scraped-render',
  ]);
  for (const mesh of world.outdoorMeshes.slice(2)) mesh.material!.dispose();
  expect(watching.size).toBe(0);
});

test('other worlds and a missing catalog keep the classic path', async () => {
  const { scene, watching } = await setup();
  classicSurfaces(scene, [new PBRMaterial('region_road_minor', scene)], false);
  classicSurfaces(scene, [new PBRMaterial('road_major', scene)], true);
  expect(watching.size).toBe(0);
});

function packedWalls() {
  const { json, bin } = triangle();
  const names = ['region_wall_a', 'region_wall_b'];
  json.materials = names.map(name => ({
    name,
    pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] },
  }));
  for (const [i, node] of json.nodes!.entries()) {
    node.name = 'static/okhtyrka/' + names[i];
    node.translation = [2, 0, 2];
    node.scale = [1, 1, 1];
    const p = json.meshes![i]!.primitives[0]!;
    p.material = i;
    delete p.attributes.TEXCOORD_0;
    Object.assign(json.accessors![i]!, { componentType: i ? 5120 : 5122, normalized: true });
    json.bufferViews![i]!.byteStride = i ? 4 : 8;
  }
  new Int16Array(bin.buffer, 0, 12).set([-32767, 0, 0, 0, 32767, 0, 0, 0, 0, 32767, 0, 0]);
  new Int8Array(bin.buffer, 36, 12).set([0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0]);
  const packet = makeTilePacket(json, bin.length)!;
  packet.body.set(bin);
  return packet.buffer;
}

test('replays mixed packed worker rows once for city art, retaining ordinary worker adoption elsewhere', async () => {
  const { scene } = await setup();
  const ordinary = new Scene(engine);
  const bytes = packedWalls();
  const parts = readBinaryTile(bytes);
  const preparedBatches = planTileBatches(parts);
  expect(preparedBatches).toHaveLength(1);
  for (const target of [ordinary, scene]) {
    target.useRightHandedSystem = true;
    const { meshes } = await importBinaryTile(target, bytes, {
      preparedBatches,
      url: 'tile',
      resolve: async path => path,
    });
    expect(meshes.slice(1).reduce((total, m) => total + m.getTotalIndices(), 0)).toBe(6);
    if (target === ordinary) expect(meshes).toHaveLength(2);
    else
      expect(meshes.slice(1).map(m => m.material!.name)).toEqual([
        'region_wall_a',
        'region_wall_b',
      ]);
  }
  parts[1]!.name = 'static/okhtyrka/nb3/house/12';
  expect(planTileBatches(parts)).toHaveLength(0);
});

test('slate sheets keep their frame, crop rows and road stones use measured world scale, authored layouts remain untouched', () => {
  expect(citySurface('roof_slate_tex')?.projection).toBe('slate');
  expect(citySurface('ground_field_2')?.key).toBe('mat-sunflower-seedlings');
  expect(citySurface('road_minor')).toEqual(citySurface('region_road_minor'));
  for (const name of [
    'road_marking',
    'water',
    'region_water',
    'kit_atlas',
    'panel_gray_tex',
    'house_facade_tex',
    'sign_face',
    'region_photo_board',
    'path_extra',
    'constructor',
  ])
    expect(citySurface(name)).toBeUndefined();
});

const asphalt = [
  'road_major',
  'road_minor',
  'road_service',
  'yard_asphalt',
  'asphalt_plain',
  'region_road_major',
  'region_road_minor',
];
const localTone = [
  ...asphalt,
  ...['road_concrete', 'road_dirt', 'region_road_service', 'shoulder_dirt', 'road_gravel'],
  ...['sidewalk', 'house_path', 'path', 'path_river_gravel', 'path_river_dirt'],
  ...['rail_ballast', 'region_rail', 'terrain', 'ground_wet_bank', 'ground_sand'],
  ...['ground_grass_0', 'ground_grass_1', 'ground_grass_2', 'green_park', 'green_grass'],
  ...['green_forest', 'green_cemetery', 'green_meadow_a', 'green_meadow_b', 'green_meadow_c'],
];

test('streets, paths and greens keep their own tone and take only the new grain', () => {
  // Any share of raw albedo turned dark streets sidewalk-grey and paths pink.
  for (const name of localTone) expect([name, citySurface(name)?.albedo]).toEqual([name, 0]);
  // Crops have no identity in the flat zone colour, so they keep the photographed one.
  for (const i of [0, 1, 2, 3])
    expect(citySurface('ground_field_' + i)?.albedo).toBeGreaterThan(0.5);
});

test('repeat breaking and old-tile removal are typed surface policies', () => {
  for (const name of asphalt)
    expect([name, citySurface(name)?.detile, citySurface(name)?.flatBase]).toEqual([
      name,
      true,
      true,
    ]);
  for (const name of ['road_dirt', 'green_park', 'ground_grass_2', 'ground_field_3'])
    expect(citySurface(name)?.detile).toBe(true);
  // Swapping UV axes would cross crop rows and furrows.
  for (const i of [0, 1, 2]) expect(citySurface('ground_field_' + i)?.detile).toBeFalsy();
  // Terrain and authored river textures must never collapse to their mean.
  for (const name of ['terrain', 'path_river_dirt', 'green_park', 'sidewalk'])
    expect(citySurface(name)?.flatBase).toBeFalsy();
});

test('the shader takes policies from uniforms and avoids per-pixel trig', async () => {
  const { scene, watching } = await setup();
  const standard = new StandardMaterial('region_road_minor', scene);
  bindCitySurface(standard);
  const plugin = standard.pluginManager!.getPlugin('BellCitySurface')!;
  for (const apply of watching.keys()) apply(new Texture(null, scene));
  let info: number[] = [];
  plugin.hardBindForSubMesh(
    {
      setTexture: () => {},
      updateFloat4: (_: string, ...v: number[]) => (info = v),
    } as unknown as UniformBuffer,
    scene,
    engine,
    null!,
  );
  expect(info).toEqual([0.46, 0, 0, 3]);
  const code = plugin.getCustomCode('fragment')!.CUSTOM_FRAGMENT_UPDATE_DIFFUSE!;
  expect(code).not.toMatch(/\b(sin|cos)\(/);
});

test('tone-keeping surfaces leave the light clamp its classic input', async () => {
  const { scene } = await setup();
  const standard = new StandardMaterial('region_road_minor', scene);
  bindCitySurface(standard);
  const code = standard
    .pluginManager!.getPlugin('BellCitySurface')!
    .getCustomCode('fragment')!.CUSTOM_FRAGMENT_UPDATE_DIFFUSE!;
  // StandardMaterial computes clamp(light * diffuseColor) * baseColor, with daylight above 1.
  // Moving the tint into baseColor therefore darkens dark streets to less than half.
  const [own, kept] = code
    .replace(/\/\/.*/g, '')
    .split('if (bellSurfaceInfo.y > 0.0) {')[1]!
    .split('} else {');
  expect(own).toContain('diffuseColor = vec3(1.0);');
  expect(kept).toContain('baseColor.rgb *= detail;');
  expect(kept).not.toContain('diffuseColor');
  // Only a surface with a tone of its own (lawns, asphalt) sets the light response elsewhere.
  const [toned, rest] = code.split('if (bellSurfaceInfo.x > 0.0) {');
  expect(toned).toContain('if (bellSurfaceTone.a > 0.0) {');
  expect(toned!.match(/diffuseColor = /g)).toHaveLength(1);
  expect(rest!.match(/diffuseColor = /g)).toHaveLength(1);
});

test('lawns are green and asphalt is a mid grey, whatever tint the map exported', () => {
  for (const name of LAWN_NAMES) {
    const [r, g, b] = citySurface(name)!.tone!;
    expect(g).toBeGreaterThan(r * 1.1);
    expect(g).toBeGreaterThan(b * 1.8);
  }
  for (const name of ['road_major', 'road_minor', 'road_service', 'asphalt_plain']) {
    const tone = citySurface(name)!.tone!;
    expect(Math.max(...tone) - Math.min(...tone)).toBeLessThan(0.05);
    expect(tone[1]).toBeGreaterThan(0.4);
    expect(tone[1]).toBeLessThan(0.6);
  }
});
