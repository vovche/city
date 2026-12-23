import { afterEach, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { installCityArt } from '../../src/render/okh-art/textures';
import { bindCitySurface, surfaceName } from '../../src/render/okh-art/surface-plugin';
import { atlasZone, cityAtlas, DETAIL_ZONE } from '../../src/render/okh-art/atlas-surfaces';

let engine: NullEngine | undefined;
afterEach(() => engine?.dispose());

const { none, mineral, wood, paint } = DETAIL_ZONE;
const strip = (i: number) => atlasZone('fence', 0.3, (i + 0.5) / 9);
const cell = (slot: number, x = 0.5, y = 0.5) =>
  atlasZone('kit', ((slot % 8) + x) / 8, (Math.floor(slot / 8) + y) / 8);
// House atlas: 1024x512 px, 32 px/m, 4 px gutters (build_house_facades.cell_origin).
const house = (row: number, wall: number, x: number, y: number) =>
  atlasZone(
    'house',
    ([4, 328, 652][wall]! + x * 32) / 1024,
    (4 + row * 127 + (3.85 - y) * 32) / 512,
  );

test('material names select an atlas family', () => {
  expect(cityAtlas('fence_tex')).toBe('fence');
  expect(cityAtlas('kit_atlas')).toBe('kit');
  expect(cityAtlas('house_facade_tex')).toBe('house');
  for (const n of ['brick_red_tex', 'brick_red_tex_c', 'brick_white_tex_b', 'panel_gray_tex_b'])
    expect(cityAtlas(n)).toBe('wall');
  for (const n of ['sign_face', 'school_blue', 'window_glass', 'constructor', 'kit_atlas_x'])
    expect(cityAtlas(n)).toBeUndefined();
});

test('fence strips keep their material, chain link stays untouched', () => {
  expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(strip)).toEqual([
    wood,
    wood,
    wood,
    wood,
    paint,
    paint,
    none,
    mineral,
    mineral,
  ]);
});

test('kit windows, glazing, mesh, vegetation and cars are excluded', () => {
  for (const s of [19, 20, 21, 22, 23, 24, 60, 61, 36, 41, 42, 46, 53, 55, 62, 63])
    expect([s, cell(s)]).toEqual([s, none]);
  for (const s of [11, 12, 13, 18, 56, 59, 37, 38]) expect([s, cell(s)]).toEqual([s, mineral]);
  for (const s of [14, 25, 26, 34, 39]) expect([s, cell(s)]).toEqual([s, wood]);
  for (const s of [28, 35, 40]) expect([s, cell(s)]).toEqual([s, paint]);
  expect(cell(27, 0.5, 0.25)).toBe(none);
  expect(cell(27, 0.5, 0.75)).toBe(wood);
});

test('house facade zones follow the exporter metres', () => {
  expect(house(0, 0, 4.6, 2)).toBe(mineral); // brick
  expect(house(0, 0, 4.6, 0.4)).toBe(mineral); // plinth
  expect(house(0, 0, 3.3, 1.2)).toBe(wood); // door leaf
  expect(house(0, 0, 3.58, 1.98)).toBe(none); // yellow handle
  expect(house(0, 0, 6, 2.4)).toBe(none); // street window
  expect(house(2, 1, 1.9, 2.4)).toBe(none); // shutter of white-blue
  expect(house(3, 2, 2.4, 2.4)).toBe(none); // tall modern window
  expect(house(0, 0, 1.63, 3)).toBe(none); // gas riser
  expect(house(0, 0, 5, 3.26)).toBe(none); // gas main
  expect(house(2, 0, 1.63, 3)).toBe(mineral); // no gas on white-blue
});

async function setup(webGLVersion = 2) {
  engine = new NullEngine();
  Object.defineProperty(engine, 'webGLVersion', { value: webGLVersion, configurable: true });
  const scene = new Scene(engine);
  engine.getRenderingCanvas = () => ({}) as HTMLCanvasElement;
  const spec = { width: 4, height: 4, space: 'srgb', bc7: 'b', astc: 'a', webp: 'w' };
  const entry = (metres: number) => ({ low: spec, medium: spec, high: spec, film: spec, metres });
  const model = {
    title: 't',
    lods: [
      {
        url: 'a.glb',
        triangles: 1,
        materials: { w: 'mat-gate-repaint' },
        lights: { day: 'mat-gate-repaint', night: 'mat-gate-repaint', dusk: 'mat-gate-repaint' },
      },
    ],
  };
  const fetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      Response.json({
        version: 1,
        objects: { house: model, station: model },
        textures: {
          'mat-fence-cast-stone': entry(2),
          'mat-silvered-pine': entry(1.5),
          'mat-gate-repaint': entry(0.34),
        },
      })) as unknown as typeof globalThis.fetch;
    const art = (await installCityArt(scene, 'low'))!;
    const watching = new Map<(t: Texture) => void, string>();
    art.watch = (k, apply) => {
      watching.set(apply, k);
      return () => watching.delete(apply);
    };
    return { scene, watching };
  } finally {
    globalThis.fetch = fetch;
  }
}

test('cut-out fence binds through the existing entry point and releases its textures', async () => {
  const { scene, watching } = await setup();
  const material = new StandardMaterial('outdoor-batch/fence_tex/1', scene);
  material.diffuseTexture = new Texture(null, scene);
  material.useAlphaFromDiffuseTexture = true;
  bindCitySurface(material, 'fence_tex');
  bindCitySurface(material, 'fence_tex');
  expect(surfaceName(material)).toBe('fence_tex');
  expect([...watching.values()].sort()).toEqual([
    'mat-fence-cast-stone',
    'mat-gate-repaint',
    'mat-silvered-pine',
  ]);
  const plugin = material.pluginManager!.getPlugin('BellCitySurface')!;
  const info: number[][] = [];
  const bound: unknown[] = [];
  const ubo = {
    setTexture: (_: string, t: Texture) => bound.push(t),
    updateFloat4: (_: string, ...v: number[]) => info.push(v),
  } as unknown as UniformBuffer;
  plugin.hardBindForSubMesh(ubo, scene, engine!, null!);
  expect(info.at(-1)).toEqual([0, 0, 0, 0]);
  for (const apply of watching.keys()) apply(new Texture(null, scene));
  plugin.hardBindForSubMesh(ubo, scene, engine!, null!);
  expect(info.at(-1)).toEqual([2, 1.5, 0.34, 0]);
  material.dispose();
  expect(watching.size).toBe(0);
});

test('wall textures take one sampler; untextured or translucent materials are left alone', async () => {
  const { scene, watching } = await setup();
  const wall = new StandardMaterial('brick_red_tex_b', scene);
  wall.diffuseTexture = new Texture(null, scene);
  bindCitySurface(wall);
  expect([...watching.values()]).toEqual(['mat-fence-cast-stone']);
  const samplers: string[] = [];
  wall.pluginManager!.getPlugin('BellCitySurface')!.getSamplers(samplers);
  expect(samplers).toEqual(['bellAtlasMineral']);
  bindCitySurface(new StandardMaterial('kit_atlas', scene));
  const glass = new StandardMaterial('house_facade_tex', scene);
  glass.diffuseTexture = new Texture(null, scene);
  glass.alpha = 0.5;
  bindCitySurface(glass);
  expect(watching.size).toBe(1);
});

test('WebGL1 has no explicit gradients, so the atlas stays plain', async () => {
  const { scene, watching } = await setup(1);
  const material = new StandardMaterial('kit_atlas', scene);
  material.diffuseTexture = new Texture(null, scene);
  bindCitySurface(material);
  expect(watching.size).toBe(0);
});
