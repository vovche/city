import { afterEach, expect, test } from 'bun:test';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { artUrl } from '../../src/render/okh-art/catalog';
import { installCityArt } from '../../src/render/okh-art/textures';
import {
  buildTrunkVertexData,
  createCityTreeSystem,
  TREE_SPECIES,
  type TreesManifest,
  type TreeSpecies,
} from '../../src/render/volumetric-trees';

const originalFetch = globalThis.fetch;
const originalBitmap = globalThis.createImageBitmap;

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.createImageBitmap = originalBitmap;
});

interface PendingRequest {
  path: string;
  finish: (response: Response) => void;
  signal?: AbortSignal | null;
  done: boolean;
}

function barkEntry(name: string, metres: number) {
  const spec = (tier: string) => ({
    width: 4,
    height: 4,
    space: 'srgb' as const,
    bc7: `${name}-${tier}.bc7.ktx2`,
    astc: `${name}-${tier}.astc.ktx2`,
    webp: `${name}-${tier}.webp`,
  });
  return {
    low: spec('low'),
    medium: spec('medium'),
    high: spec('high'),
    film: spec('film'),
    metres,
  };
}

function catalog() {
  const lod = {
    url: 'models/test.glb',
    triangles: 1,
    materials: { wall: 'tile' },
    lights: { day: 'tile', dusk: 'tile', night: 'tile' },
  };
  const model = { title: 'test', lods: [lod] };
  return {
    version: 1 as const,
    textures: {
      tile: barkEntry('tile', 1),
      'mat-willow-bark': barkEntry('willow', 0.78),
      'mat-poplar-bark': barkEntry('poplar', 0.22),
    },
    objects: { station: model, house: model },
  };
}

function setup() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  engine.getRenderingCanvas = () => ({}) as HTMLCanvasElement;
  const requests: PendingRequest[] = [];
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) =>
    new Promise<Response>(resolve => {
      requests.push({
        path: String(input),
        finish: resolve,
        signal: init?.signal,
        done: false,
      });
    })) as unknown as typeof fetch;
  globalThis.createImageBitmap = (async () => ({
    width: 4,
    height: 4,
    close() {},
  })) as unknown as typeof createImageBitmap;
  return { engine, scene, requests };
}

async function installArt(scene: Scene, requests: PendingRequest[]) {
  const job = installCityArt(scene, 'low');
  expect(requests.map(r => r.path)).toEqual([artUrl('catalog.json')]);
  requests[0]!.done = true;
  requests[0]!.finish(Response.json(catalog()));
  const art = await job;
  expect(art).toBeDefined();
  return art!;
}

function pendingPaths(requests: PendingRequest[]): string[] {
  return requests
    .filter(r => !r.done)
    .map(r => r.path)
    .sort();
}

function take(requests: PendingRequest[], suffix: string): PendingRequest {
  const request = requests.find(r => !r.done && r.path.endsWith(suffix));
  if (!request) {
    throw new Error(
      `No pending request for ${suffix}: ${requests.map(r => `${r.path}${r.done ? ' (done)' : ''}`).join(', ')}`,
    );
  }
  request.done = true;
  return request;
}

const flush = () => Bun.sleep(10);

function allSpeciesManifest(): TreesManifest {
  return {
    format: 'bell-trees',
    version: 1,
    species: [...TREE_SPECIES],
    trees: TREE_SPECIES.map((_, index) => [index * 10 + 5, 0, 5, 1, index, 0]),
  };
}

function trunkMaterial(scene: Scene, species: TreeSpecies): PBRMaterial {
  const mesh = scene.getMeshByName(`volumetric-trees/trunk/${species}/0_0`) as Mesh | null;
  expect(mesh).not.toBeNull();
  return mesh!.material as PBRMaterial;
}

test('only willow and poplar trunks watch NB3 bark on every quality and keep procedural fallbacks', async () => {
  const { engine, scene, requests } = setup();
  try {
    const art = await installArt(scene, requests);
    const system = createCityTreeSystem(scene, allSpeciesManifest());

    expect(pendingPaths(requests)).toEqual([artUrl('poplar-low.webp'), artUrl('willow-low.webp')]);
    // No direct ZP bark asset URLs are requested alongside the CityArt catalog keys.
    expect(requests.some(r => /zp-pbr|bark_willow/.test(r.path))).toBe(false);

    const oak = trunkMaterial(scene, 'oak');
    const linden = trunkMaterial(scene, 'linden');
    const spruce = trunkMaterial(scene, 'spruce');
    const birch = trunkMaterial(scene, 'birch');
    const willow = trunkMaterial(scene, 'willow');
    const poplar = trunkMaterial(scene, 'poplar');
    expect(oak.name).toBe('tree_bark_dark');
    expect(linden).toBe(oak);
    expect(spruce).toBe(oak);
    expect(birch.name).toBe('tree_bark_birch');
    expect(willow.name).toBe('tree_bark_willow');
    expect(poplar.name).toBe('tree_bark_poplar');

    // Unresolved NB3 bark keeps one shared procedural dark fallback, not duplicates.
    expect(willow.albedoTexture).toBe(oak.albedoTexture);
    expect(poplar.albedoTexture).toBe(oak.albedoTexture);
    expect(willow.bumpTexture).toBe(oak.bumpTexture);
    expect(poplar.bumpTexture).toBe(oak.bumpTexture);
    expect(oak.albedoTexture).toBeInstanceOf(RawTexture);
    expect(birch.albedoTexture).toBeInstanceOf(RawTexture);
    expect((birch.albedoTexture as RawTexture).name).toBe('tree_bark_birch_diffuse');
    expect(birch.bumpTexture).toBeInstanceOf(RawTexture);

    take(requests, 'poplar-low.webp').finish(new Response('ok'));
    take(requests, 'willow-low.webp').finish(new Response('ok'));
    await flush();

    let poplarTex = poplar.albedoTexture as Texture;
    let willowTex = willow.albedoTexture as Texture;
    expect(poplarTex).not.toBeInstanceOf(RawTexture);
    expect(willowTex).not.toBeInstanceOf(RawTexture);
    expect(poplarTex.name).toBe('tile:poplar-low.webp');
    expect(willowTex.name).toBe('tile:willow-low.webp');
    expect(poplarTex.gammaSpace).toBe(true);
    expect(willowTex.gammaSpace).toBe(true);
    expect(poplarTex.vScale).toBeCloseTo(-4.6 / 0.22);
    expect(willowTex.vScale).toBeCloseTo(-4.6 / 0.78);
    expect(Number.isInteger(2 * willowTex.uScale)).toBe(true);

    // Trunk UVs tile around the circumference and up branches; CityArt bark wraps repeat.
    const uvs = buildTrunkVertexData().uvs!;
    let minU = Infinity,
      maxU = -Infinity,
      minV = Infinity,
      maxV = -Infinity;
    for (let i = 0; i < uvs.length; i += 2) {
      minU = Math.min(minU, uvs[i]!);
      maxU = Math.max(maxU, uvs[i]!);
      minV = Math.min(minV, uvs[i + 1]!);
      maxV = Math.max(maxV, uvs[i + 1]!);
    }
    expect(minU).toBeCloseTo(0, 6);
    expect(maxU).toBeCloseTo(2, 6);
    expect(minV).toBeCloseTo(0, 6);
    expect(maxV).toBeGreaterThan(1.4);
    for (const tex of [poplarTex, willowTex]) {
      expect(tex.wrapU).toBe(Texture.WRAP_ADDRESSMODE);
      expect(tex.wrapV).toBe(Texture.WRAP_ADDRESSMODE);
      expect(tex.invertY).toBe(false);
      expect(tex.coordinatesIndex).toBe(0);
    }

    // Material response and procedural normals stay intact for both NB3 species.
    for (const mat of [willow, poplar]) {
      expect(mat.roughness).toBe(0.95);
      expect(mat.metallic).toBe(0);
      expect(mat.backFaceCulling).toBe(false);
      expect(mat.twoSidedLighting).toBe(true);
      expect(mat.bumpTexture).toBeInstanceOf(RawTexture);
    }
    // Birch and other species keep their procedural bindings.
    expect(birch.albedoTexture).toBeInstanceOf(RawTexture);
    expect(oak.albedoTexture).toBeInstanceOf(RawTexture);

    for (const tier of ['medium', 'high', 'film'] as const) {
      const previousPoplar = poplar.albedoTexture as Texture;
      const previousWillow = willow.albedoTexture as Texture;
      art.setQuality(tier);
      expect(pendingPaths(requests)).toEqual([
        artUrl(`poplar-${tier}.webp`),
        artUrl(`willow-${tier}.webp`),
      ]);
      // Old bindings remain until the replacement is ready.
      expect(poplar.albedoTexture).toBe(previousPoplar);
      expect(willow.albedoTexture).toBe(previousWillow);

      take(requests, `poplar-${tier}.webp`).finish(new Response('ok'));
      take(requests, `willow-${tier}.webp`).finish(new Response('ok'));
      await flush();

      poplarTex = poplar.albedoTexture as Texture;
      willowTex = willow.albedoTexture as Texture;
      expect(poplarTex.name).toBe(`tile:poplar-${tier}.webp`);
      expect(willowTex.name).toBe(`tile:willow-${tier}.webp`);
      expect(poplarTex).not.toBe(previousPoplar);
      expect(willowTex).not.toBe(previousWillow);
      expect(scene.textures.includes(previousPoplar)).toBe(false);
      expect(scene.textures.includes(previousWillow)).toBe(false);
    }

    const finalPoplar = poplar.albedoTexture as Texture;
    const finalWillow = willow.albedoTexture as Texture;
    system.dispose();
    expect(scene.textures.includes(finalPoplar)).toBe(false);
    expect(scene.textures.includes(finalWillow)).toBe(false);
    expect(scene.textures.filter(t => (t.name ?? '').startsWith('tree_')).length).toBe(0);
    const requestCount = requests.length;
    art.setQuality('low');
    expect(requests.length).toBe(requestCount);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test('without CityArt willow and poplar keep procedural dark bark and birch stays birch', () => {
  const { engine, scene } = setup();
  try {
    const system = createCityTreeSystem(scene, allSpeciesManifest());
    const oak = trunkMaterial(scene, 'oak');
    const birch = trunkMaterial(scene, 'birch');
    const willow = trunkMaterial(scene, 'willow');
    const poplar = trunkMaterial(scene, 'poplar');

    expect(oak.name).toBe('tree_bark_dark');
    expect(birch.name).toBe('tree_bark_birch');
    expect(willow === oak).toBe(true);
    expect(poplar === oak).toBe(true);
    expect(willow.albedoTexture).toBe(oak.albedoTexture);
    expect(poplar.albedoTexture).toBe(oak.albedoTexture);
    expect(willow.bumpTexture).toBe(oak.bumpTexture);
    expect(poplar.bumpTexture).toBe(oak.bumpTexture);
    expect((oak.albedoTexture as RawTexture).name).toBe('tree_bark_dark_diffuse');
    expect((birch.albedoTexture as RawTexture).name).toBe('tree_bark_birch_diffuse');
    expect(willow.albedoTexture).toBeInstanceOf(RawTexture);
    expect(poplar.albedoTexture).toBeInstanceOf(RawTexture);
    expect(scene.textures.some(t => (t.name ?? '').endsWith('_asset'))).toBe(false);

    system.dispose();
    expect(scene.textures.filter(t => (t.name ?? '').startsWith('tree_')).length).toBe(0);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test('bark watchers share CityArt slots, avoid duplicate loads and release on teardown', async () => {
  const { engine, scene, requests } = setup();
  try {
    const art = await installArt(scene, requests);
    const willowManifest = (xs: number[]): TreesManifest => ({
      format: 'bell-trees',
      version: 1,
      species: ['willow'],
      trees: xs.map(x => [x, 0, 0, 1, 0, 0]),
    });
    const first = createCityTreeSystem(scene, willowManifest([5, 600]));
    expect(pendingPaths(requests)).toEqual([artUrl('willow-low.webp')]);
    const firstTrunks = scene.meshes.filter(m => m.name.startsWith('volumetric-trees/trunk/'));
    expect(firstTrunks).toHaveLength(2);
    expect(firstTrunks[0]!.material).toBe(firstTrunks[1]!.material);
    const firstMaterial = firstTrunks[0]!.material as PBRMaterial;

    take(requests, 'willow-low.webp').finish(new Response('ok'));
    await flush();
    const texture = firstMaterial.albedoTexture as Texture;
    expect(texture.name).toBe('tile:willow-low.webp');

    const second = createCityTreeSystem(scene, willowManifest([5]));
    expect(pendingPaths(requests)).toEqual([]);
    expect(requests.filter(r => r.path.endsWith('willow-low.webp'))).toHaveLength(1);
    const secondTrunk = second
      .shadowCasters()
      .find(m => m.name === 'volumetric-trees/trunk/willow/0_0') as Mesh;
    const secondMaterial = secondTrunk.material as PBRMaterial;
    expect(secondMaterial).not.toBe(firstMaterial);
    expect(secondMaterial.albedoTexture).toBe(texture);

    // One system can go away while the shared texture remains bound for the other.
    first.dispose();
    expect(scene.textures.includes(texture)).toBe(true);
    expect(secondMaterial.albedoTexture).toBe(texture);

    art.setQuality('medium');
    expect(pendingPaths(requests)).toEqual([artUrl('willow-medium.webp')]);
    const pending = take(requests, 'willow-medium.webp');
    second.dispose();
    expect(pending.signal?.aborted).toBe(true);
    pending.finish(new Response('ok'));
    await flush();

    expect(scene.textures.includes(texture)).toBe(false);
    expect(scene.textures.filter(t => (t.name ?? '').startsWith('tile:')).length).toBe(0);
    const requestCount = requests.length;
    art.setQuality('high');
    expect(requests.length).toBe(requestCount);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test('failed NB3 bark keeps the procedural fallback and retries after a quality change', async () => {
  const { engine, scene, requests } = setup();
  try {
    const art = await installArt(scene, requests);
    const system = createCityTreeSystem(scene, {
      format: 'bell-trees',
      version: 1,
      species: ['poplar', 'willow'],
      trees: [
        [5, 0, 0, 1, 0, 0],
        [5, 0, 10, 1, 1, 0],
      ],
    });
    const poplar = trunkMaterial(scene, 'poplar');
    const willow = trunkMaterial(scene, 'willow');
    take(requests, 'poplar-low.webp').finish(new Response('', { status: 404 }));
    take(requests, 'willow-low.webp').finish(new Response('ok'));
    await flush();

    expect(poplar.albedoTexture).toBeInstanceOf(RawTexture);
    expect((poplar.albedoTexture as RawTexture).name).toBe('tree_bark_dark_diffuse');
    expect((willow.albedoTexture as Texture).name).toBe('tile:willow-low.webp');

    art.setQuality('medium');
    expect(pendingPaths(requests)).toEqual([
      artUrl('poplar-medium.webp'),
      artUrl('willow-medium.webp'),
    ]);
    expect(poplar.albedoTexture).toBeInstanceOf(RawTexture);
    take(requests, 'poplar-medium.webp').finish(new Response('ok'));
    take(requests, 'willow-medium.webp').finish(new Response('ok'));
    await flush();
    expect((poplar.albedoTexture as Texture).name).toBe('tile:poplar-medium.webp');
    expect((willow.albedoTexture as Texture).name).toBe('tile:willow-medium.webp');

    system.dispose();
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
