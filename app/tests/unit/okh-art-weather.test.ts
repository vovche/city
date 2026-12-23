import { expect, test } from 'bun:test';
import { AssetContainer } from '@babylonjs/core/assetContainer';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Scene } from '@babylonjs/core/scene';
import catalog from '../../public/assets/okh-nb3/catalog.json';
import type { ArtCatalog, ArtLod } from '../../src/render/okh-art/catalog';
import {
  WEATHER_FAR_M,
  WEATHER_FACES,
  WEATHER_JITTER_M,
  WEATHER_KEYS,
  weatherExtent,
} from '../../src/render/okh-art/house-weather';
import { createBatch } from '../../src/render/okh-art/model-batch';
import { selectLod } from '../../src/render/okh-art/model-sites';
import type { CityArt } from '../../src/render/okh-art/textures';
import { QUALITIES } from '../../src/render/quality-levels';

const real = catalog as unknown as ArtCatalog;
const KEYS = Object.values(WEATHER_KEYS);

async function build(id: string, textures: ArtCatalog['textures']) {
  const engine = new NullEngine();
  // Real engines upload raw pixels at once; NullEngine never marks them ready.
  const raw = engine.createRawTexture.bind(engine);
  engine.createRawTexture = (...args: Parameters<typeof raw>) => {
    const internal = raw(...args);
    internal.isReady = true;
    return internal;
  };
  const scene = new Scene(engine);
  const tex = new Texture(null, scene);
  tex.isReady = () => true;
  const bindings = new Map<string, (t: Texture) => void>();
  const art = {
    quality: 'high',
    catalog: { textures },
    watch(key: string, apply: (t: Texture) => void) {
      bindings.set(key, apply);
      // Weather files never arrive unless a test delivers them.
      if (!KEYS.includes(key)) apply(tex);
      return () => bindings.delete(key);
    },
  };
  const lod = { url: 'data/x.glb', materials: { concrete: 'paint' }, lights: { night: 'lamp' } };
  const batch = createBatch(
    scene,
    art as unknown as CityArt,
    id,
    lod as unknown as ArtLod,
    'night',
    async () => {
      const group = new AssetContainer(scene);
      const mesh = CreateBox('concrete', {}, scene);
      mesh.setVerticesData('uv2', mesh.getVerticesData('uv')!);
      const material = new PBRMaterial('concrete', scene);
      mesh.material = material;
      group.meshes.push(mesh);
      group.materials.push(material);
      group.removeAllFromScene();
      return group;
    },
    () => {},
  );
  await Bun.sleep(2);
  const ready = batch.available();
  const mesh = scene.meshes.find(m => m.name === `hero/nb3/${id}/concrete`)!;
  const mat = mesh.material as ShaderMaterial;
  // Bound values have no public getters.
  const bound = mat as unknown as {
    _textures: Record<string, Texture>;
    _floats: Record<string, number>;
  };
  return { engine, scene, batch, ready, mat, bound, bindings, art };
}

test('only house LOD0 concrete weathers, without waiting for the optional files', async () => {
  const near = await build('house/0', real.textures);
  expect(near.ready).toBe(true);
  expect(near.mat.options.defines.join()).toContain('WEATHER');
  expect(near.mat.options.samplers.filter(s => s.endsWith('Decal'))).toHaveLength(2);
  const defines = near.mat.options.defines.join();
  const placeholders = ['splashDecal', 'bloomDecal'].map(s => near.bound._textures[s]!);
  for (const p of placeholders) expect(p.getSize().width).toBe(1);
  const late = new Texture(null, near.scene);
  near.bindings.get(WEATHER_KEYS.splash)!(late);
  expect(near.bound._textures.splashDecal).toBe(late);
  expect(near.mat.options.defines.join()).toBe(defines);
  near.batch.dispose();
  expect(near.bindings.size).toBe(0);
  for (const p of placeholders) expect(near.scene.textures).not.toContain(p);
  near.engine.dispose();
  for (const id of ['house/1', 'house/2', 'station/0']) {
    const other = await build(id, real.textures);
    expect(other.mat.options.defines.join()).not.toContain('WEATHER');
    for (const key of KEYS) expect(other.bindings.has(key)).toBe(false);
    other.engine.dispose();
  }
});

test('a catalog without either key or its dimensions keeps the plain material', async () => {
  for (const key of KEYS) {
    const { metres: _, ...bare } = real.textures[key]!;
    for (const textures of [{}, { ...real.textures, [key]: bare as never }]) {
      const house = await build('house/0', textures);
      expect(house.ready).toBe(true);
      expect(house.mat.options.defines.join()).not.toContain('WEATHER');
      expect(house.bindings.has(key)).toBe(false);
      house.engine.dispose();
    }
  }
});

test('the fade ends at the LOD0 limit of the current quality', async () => {
  for (const q of QUALITIES) {
    expect(selectLod('house', q, WEATHER_FAR_M[q])).toBe(0);
    expect(selectLod('house', q, WEATHER_FAR_M[q] + 0.01)).toBe(1);
  }
  const house = await build('house/0', real.textures);
  expect(house.bound._floats.weatherFar).toBe(WEATHER_FAR_M.high);
  house.art.quality = 'low';
  house.batch.available();
  expect(house.bound._floats.weatherFar).toBe(WEATHER_FAR_M.low);
  house.engine.dispose();
});

test('every patch stays on an outer plinth face, clear of steps and corners', async () => {
  const bytes = await Bun.file(
    'public/assets/okh-nb3/' + real.objects.house.lods[0]!.url,
  ).arrayBuffer();
  const length = new DataView(bytes).getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length)));
  const prim = gltf.meshes
    .flatMap((m: { primitives: { material: number }[] }) => m.primitives)
    .find((p: { material: number }) => gltf.materials[p.material].name === 'concrete');
  const acc = gltf.accessors[prim.attributes.POSITION];
  const view = gltf.bufferViews[acc.bufferView];
  const start = 28 + length + (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const p = new Float32Array(bytes.slice(start, start + acc.count * 12));
  const points = Array.from({ length: acc.count }, (_, i) => [...p.slice(i * 3, i * 3 + 3)]);
  const steps = points.filter(v => v[2]! > 4.01).map(v => v[0]!);
  expect(steps.length).toBeGreaterThan(0);
  for (const face of WEATHER_FACES) {
    const along = face.axis === 'x' ? 2 : 0;
    const across = face.axis === 'x' ? 0 : 2;
    const wall = points.filter(v => Math.abs(v[across]! - face.plane) < 0.001);
    const end = Math.max(...wall.map(v => v[along]!));
    expect(end).toBeGreaterThanOrEqual(4);
    for (const kind of ['splash', 'bloom'] as const) {
      const { half, top } = weatherExtent(real.textures[WEATHER_KEYS[kind]]!, kind);
      const lo = face[kind] - WEATHER_JITTER_M - half;
      const hi = face[kind] + WEATHER_JITTER_M + half;
      expect(Math.max(-lo, hi)).toBeLessThan(end - 0.3);
      expect(top).toBeLessThanOrEqual(0.55);
      if (face.axis === 'z' && face.plane > 0)
        expect(hi < Math.min(...steps) - 0.2 || lo > Math.max(...steps) + 0.2).toBe(true);
    }
  }
});

test('each tier has its own weather files', () => {
  for (const key of KEYS)
    expect(new Set(QUALITIES.map(q => real.textures[key]![q].webp)).size).toBe(QUALITIES.length);
});
