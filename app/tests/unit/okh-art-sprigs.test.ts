import { afterEach, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { installCityArt } from '../../src/render/okh-art/textures';
import { buildSprigVertexData, SPRIG_DISTANCE_M } from '../../src/render/tree-sprigs';
import {
  createCityTreeSystem,
  TREE_SPECIES,
  type TreesManifest,
} from '../../src/render/volumetric-trees';

const originalFetch = globalThis.fetch;
const originalBitmap = globalThis.createImageBitmap;
afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.createImageBitmap = originalBitmap;
});

const KINDS = ['oak', 'poplar', 'willow', 'birch', 'lime'];

function catalog() {
  const textures: Record<string, unknown> = {};
  const entry = (name: string) => ({
    metres: 0.6,
    pivotUV: [0.5, 0.9],
    ...Object.fromEntries(
      ['low', 'medium', 'high', 'film'].map(tier => [
        tier,
        {
          width: 4,
          height: 4,
          space: 'srgb',
          bc7: `${name}-${tier}.bc7.ktx2`,
          astc: `${name}-${tier}.astc.ktx2`,
          webp: `${name}-${tier}.webp`,
        },
      ]),
    ),
  });
  textures.tile = entry('tile');
  for (const kind of KINDS)
    for (let v = 0; v < 4; v++) textures[`atlas-${kind}-sprigs/${v}`] = entry(`${kind}-${v}`);
  const lod = {
    url: 'models/test.glb',
    triangles: 1,
    materials: { wall: 'tile' },
    lights: { day: 'tile', dusk: 'tile', night: 'tile' },
  };
  const model = { title: 'test', lods: [lod] };
  return { version: 1, textures, objects: { station: model, house: model } };
}

async function setup() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  engine.getRenderingCanvas = () => ({}) as HTMLCanvasElement;
  const requests: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    requests.push(String(input));
    return String(input).endsWith('catalog.json') ? Response.json(catalog()) : new Response('ok');
  }) as unknown as typeof fetch;
  globalThis.createImageBitmap = (async () => ({
    width: 4,
    height: 4,
    close() {},
  })) as unknown as typeof createImageBitmap;
  const art = (await installCityArt(scene, 'low'))!;
  return { engine, scene, requests, art };
}

const flush = () => Bun.sleep(20);
const manifest = (trees: TreesManifest['trees']): TreesManifest => ({
  format: 'bell-trees',
  version: 1,
  species: [...TREE_SPECIES],
  trees,
});
const sprigs = (scene: Scene): Mesh[] =>
  scene.meshes.filter(m => m.name.startsWith('volumetric-trees/sprigs/')) as Mesh[];
const shown = (scene: Scene) => sprigs(scene).filter(m => m.isEnabled());
const instances = (scene: Scene) => shown(scene).reduce((n, m) => n + m.thinInstanceCount, 0);

test('the stem pivot sits on each branch tip and twigs stay at catalog size', () => {
  const branches = [{ start: [0, 2, 0], end: [1, 4, 0.5] }] as const;
  for (const weeping of [false, true]) {
    const p = buildSprigVertexData(branches, 0.6, [0.5, 0.9], weeping).positions!;
    expect(p.length).toBe(3 * 2 * 4 * 3);
    const tip = new Vector3(1, 4, 0.5);
    for (let i = 0; i < p.length; i += 3)
      expect(Vector3.Distance(tip, new Vector3(p[i]!, p[i + 1]!, p[i + 2]!))).toBeLessThan(
        0.6 * 1.1,
      );
    // Pivot (u 0.5, v 0.9) interpolated on the first quad.
    const at = (i: number) => new Vector3(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!);
    const top = Vector3.Lerp(at(0), at(1), 0.5);
    const bottom = Vector3.Lerp(at(3), at(2), 0.5);
    expect(Vector3.Distance(Vector3.Lerp(top, bottom, 0.9), tip)).toBeCloseTo(0, 5);
    if (weeping) expect(top.y).toBeLessThan(tip.y);
  }
});

test('only near matching species get sprigs, with the tree transform, at every quality', async () => {
  const { engine, scene, requests, art } = await setup();
  try {
    // One of each species 5 m from the origin, plus an oak far away.
    const rows = TREE_SPECIES.map((_, i) => [5, 1, i * 0.5, 1.2, i, 0.4] as const);
    const system = createCityTreeSystem(
      scene,
      manifest([...rows, [200, 0, 0, 1, TREE_SPECIES.indexOf('oak'), 0]]),
    );
    system.setQuality('low');
    expect(shown(scene)).toHaveLength(0);
    await flush();
    expect(instances(scene)).toBe(5);
    expect(requests.some(r => /spruce|locust|maple|sprigs/.test(r))).toBe(false);
    expect(requests.filter(r => /lime-[02]-low/.test(r))).toHaveLength(1);
    expect(shown(scene).some(m => m.name.includes('spruce'))).toBe(false);
    const oak = shown(scene).find(m => m.name.includes('/oak/'))!;
    const trunk = scene.getMeshByName('volumetric-trees/trunk/oak/0_0') as Mesh;
    expect([...oak.thinInstanceGetWorldMatrices()[0]!.m]).toEqual([
      ...trunk.thinInstanceGetWorldMatrices()[0]!.m,
    ]);
    const material = oak.material as PBRMaterial;
    expect(material.albedoTexture!.gammaSpace).toBe(true);
    expect(system.shadowCasters().some(m => m.name.includes('sprigs'))).toBe(false);

    for (const tier of ['medium', 'high', 'film'] as const) {
      art.setQuality(tier);
      system.setQuality(tier);
      await flush();
      expect(instances(scene)).toBe(5);
      expect((oak.material as PBRMaterial).albedoTexture!.name).toContain(`-${tier}.webp`);
    }

    system.setCameraPos(200, 0);
    expect(instances(scene)).toBe(1);
    system.setCameraPos(200 + SPRIG_DISTANCE_M.film + 10, 0);
    expect(instances(scene)).toBe(0);
    system.dispose();
    expect(sprigs(scene)).toHaveLength(0);
    expect(scene.materials.filter(m => m.name.startsWith('tree_'))).toHaveLength(0);
    expect(scene.textures.filter(t => /sprigs|-film\.webp|tree_/.test(t.name ?? ''))).toEqual([]);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test('added and undone rows update sprigs without camera movement', async () => {
  const { engine, scene } = await setup();
  try {
    const system = createCityTreeSystem(scene, manifest([[3, 0, 0, 1, 1, 0]]));
    system.setQuality('high');
    const undo = system.addTrees([[-3, 0, 0, 1, 1, 1]]);
    await flush();
    expect(instances(scene)).toBe(2);
    (undo as () => void)();
    expect(instances(scene)).toBe(1);
    const warm = system.warmMeshes();
    expect(warm.some(m => m.name.endsWith('warm/sprigs'))).toBe(true);
    for (const mesh of warm) mesh.dispose(false, false);
    system.dispose();
    expect(scene.textures.some(t => t.name === 'tree_sprig_placeholder')).toBe(false);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test('without city art the trees render as before', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const system = createCityTreeSystem(scene, manifest([[0, 0, 0, 1, 1, 0]]));
    system.setQuality('film');
    expect(sprigs(scene)).toHaveLength(0);
    expect(system.warmMeshes().some(m => m.name.includes('sprigs'))).toBe(false);
    system.dispose();
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
