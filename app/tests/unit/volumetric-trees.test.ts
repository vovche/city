import { afterEach, describe, expect, test } from 'bun:test';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Constants } from '@babylonjs/core/Engines/constants';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import {
  SECTOR_M,
  TREE_ALPHA_CUTOFF,
  TREE_FOLIAGE_DEFINE,
  TREE_FOLIAGE_PLUGIN_NAME,
  TREE_SPECIES,
  VolumetricFoliagePlugin,
  buildBarkPixels,
  buildCrownVertexData,
  buildFoliageAtlasPixels,
  buildTrunkVertexData,
  buildVolumeNormalPixels,
  canLoadBrowserAssets,
  createCityTreeSystem,
  isLegacyGlbTreeMesh,
  loadCityTrees,
  type TreesManifest,
} from '../../src/render/volumetric-trees';

const PBR_ROOT = fileURLToPath(new URL('../../public/assets/zp-pbr/', import.meta.url));

function expectOpenAsset(relPath: string): Buffer {
  const full = PBR_ROOT + relPath;
  expect(statSync(full).size).toBeGreaterThan(0);
  return readFileSync(full);
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function normalLength(r: number, g: number, b: number): number {
  const x = (r / 255) * 2 - 1;
  const y = (g / 255) * 2 - 1;
  const z = (b / 255) * 2 - 1;
  return Math.hypot(x, y, z);
}

function checkNormals(pixels: Uint8Array, size: number, tolerance = 0.025): void {
  expect(pixels.length).toBe(size * size * 4);
  let checked = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i]!;
    const g = pixels[i + 1]!;
    const b = pixels[i + 2]!;
    expect(pixels[i + 3]).toBe(255);
    if (r < 0 || r > 255 || g < 0 || g > 255 || b < 0 || b > 255) throw new Error('range');
    const len = normalLength(r, g, b);
    if (Math.abs(len - 1) > tolerance) {
      throw new Error(`normal length ${len} at pixel ${i / 4}`);
    }
    checked++;
  }
  expect(checked).toBe(size * size);
}

function alphaStats(diffuse: Uint8Array, size: number) {
  let transparent = 0;
  let opaque = 0;
  let coreOpaque = 0;
  let coreTotal = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const a = diffuse[(y * size + x) * 4 + 3]!;
      if (a === 0) transparent++;
      if (a >= 200) opaque++;
      if (Math.abs(x / size - 0.5) < 0.13 && y / size > 0.25 && y / size < 0.65) {
        coreTotal++;
        if (a > 128) coreOpaque++;
      }
    }
  }
  return {
    transparent: transparent / (size * size),
    opaque: opaque / (size * size),
    core: coreOpaque / Math.max(1, coreTotal),
  };
}

describe('verified open-license tree assets', () => {
  test('Streets GL foliage/volume WebPs, license and Poly Haven credits exist and are non-empty', () => {
    const webps = [
      'trees/oak_diffuse.webp',
      'trees/oak_normal.webp',
      'trees/linden0_diffuse.webp',
      'trees/linden0_normal.webp',
      'trees/linden1_diffuse.webp',
      'trees/linden1_normal.webp',
      'trees/beech_diffuse.webp',
      'trees/beech_normal.webp',
      'trees/fir_diffuse.webp',
      'trees/fir_normal.webp',
      'trees/tree_volume_normal.webp',
      'trees/bark_willow_diff.webp',
      'trees/bark_willow_nor.webp',
    ];
    for (const rel of webps) {
      const bytes = expectOpenAsset(rel);
      expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
    }
    const license = expectOpenAsset('STREETS-GL-LICENSE.txt').toString('utf8');
    expect(license).toContain('MIT');
    const credits = expectOpenAsset('POLY-HAVEN-CREDITS.txt').toString('utf8');
    expect(credits).toContain('CC0 1.0');
    for (const id of [
      'worn_asphalt',
      'cracked_concrete',
      'leafy_grass',
      'park_dirt',
      'sand_01',
      'bark_willow',
      'red_plaster_weathered',
      'grey_plaster_02',
    ]) {
      expect(credits).toContain(`https://polyhaven.com/a/${id}`);
    }
  });
});

describe('volumetric tree procedural textures', () => {
  test('buildVolumeNormalPixels is deterministic, spherical and unit-length', () => {
    const size = 32;
    const a = buildVolumeNormalPixels(size);
    const b = buildVolumeNormalPixels(size);
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(a.length).toBe(size * size * 4);
    checkNormals(a, size, 0.03);
    // Centre points at the viewer (+Z in tangent space, 2.0 encoded ~ 255).
    const centre = (Math.floor(size / 2) * size + Math.floor(size / 2)) * 4;
    expect(a[centre + 2]!).toBeGreaterThan(245);
    // Edge pixels lean horizontally, with red/blue spread across the dome.
    expect(a[centre]).toBeGreaterThan(100);
    expect(a[centre]).toBeLessThan(155);
    let minR = 255;
    let maxR = 0;
    for (let i = 0; i < a.length; i += 4) {
      minR = Math.min(minR, a[i]!);
      maxR = Math.max(maxR, a[i]!);
    }
    expect(maxR - minR).toBeGreaterThan(120);
  });

  test('buildFoliageAtlasPixels gives every species gaps, an opaque core and valid normals', () => {
    const size = 128;
    const fingerprints = new Map<string, Uint8Array>();
    for (const species of TREE_SPECIES) {
      const atlas = buildFoliageAtlasPixels(species, size);
      expect(atlas.diffuse.length).toBe(size * size * 4);
      expect(atlas.normal.length).toBe(size * size * 4);
      const stats = alphaStats(atlas.diffuse, size);
      // Organic silhouette gaps (transparent pixels) and a dense opaque leaf core.
      expect(stats.transparent).toBeGreaterThan(0.03);
      expect(stats.opaque).toBeGreaterThan(0.12);
      expect(stats.core).toBeGreaterThan(0.55);
      checkNormals(atlas.normal, size, 0.03);
      // Multi-tone colour: dark inner foliage to bright sunlit leaves.
      let minLuma = 255;
      let maxLuma = 0;
      for (let i = 0; i < atlas.diffuse.length; i += 4) {
        if (atlas.diffuse[i + 3]! < 128) continue;
        const luma = (atlas.diffuse[i]! + atlas.diffuse[i + 1]! + atlas.diffuse[i + 2]!) / 3;
        minLuma = Math.min(minLuma, luma);
        maxLuma = Math.max(maxLuma, luma);
      }
      expect(maxLuma - minLuma).toBeGreaterThan(35);
      fingerprints.set(species, atlas.diffuse);
    }
    // Deterministic bytes.
    expect(Array.from(buildFoliageAtlasPixels('oak', size).diffuse)).toEqual(
      Array.from(fingerprints.get('oak')!),
    );
    // Every species has a distinctly shaped silhouette/colour atlas.
    for (let i = 0; i < TREE_SPECIES.length; i++) {
      for (let j = i + 1; j < TREE_SPECIES.length; j++) {
        const a = fingerprints.get(TREE_SPECIES[i]!)!;
        const b = fingerprints.get(TREE_SPECIES[j]!)!;
        let different = 0;
        for (let k = 3; k < a.length; k += 4) if (a[k] !== b[k]) different++;
        expect(different).toBeGreaterThan(size * size * 0.04);
      }
    }
  });

  test('buildBarkPixels differentiates dark furrowed bark from white birch lenticels', () => {
    const size = 64;
    const dark = buildBarkPixels(false, size);
    const birch = buildBarkPixels(true, size);
    expect(dark.diffuse.length).toBe(size * size * 4);
    expect(birch.diffuse.length).toBe(size * size * 4);
    expect(Array.from(buildBarkPixels(true, size).diffuse)).toEqual(Array.from(birch.diffuse));
    checkNormals(dark.normal, size, 0.03);
    checkNormals(birch.normal, size, 0.03);
    let darkSum = 0;
    let birchSum = 0;
    let birchMin = 255;
    let birchMax = 0;
    for (let i = 0; i < dark.diffuse.length; i += 4) {
      expect(dark.diffuse[i + 3]).toBe(255);
      expect(birch.diffuse[i + 3]).toBe(255);
      darkSum += (dark.diffuse[i]! + dark.diffuse[i + 1]! + dark.diffuse[i + 2]!) / 3;
      const luma = (birch.diffuse[i]! + birch.diffuse[i + 1]! + birch.diffuse[i + 2]!) / 3;
      birchSum += luma;
      birchMin = Math.min(birchMin, luma);
      birchMax = Math.max(birchMax, luma);
    }
    const n = size * size;
    expect(birchSum / n).toBeGreaterThan(darkSum / n + 45);
    // Birch has dark horizontal lenticels against pale bark.
    expect(birchMin).toBeLessThan(110);
    expect(birchMax).toBeGreaterThan(190);
  });
});

describe('volumetric tree geometry and plugin', () => {
  test('crown templates have crossed cards, cap card, UVs and species silhouettes', () => {
    const bounds = new Map<string, { w: number; h: number }>();
    for (const species of TREE_SPECIES) {
      const data = buildCrownVertexData(species);
      const positions = data.positions!;
      const normals = data.normals!;
      const uvs = data.uvs!;
      const indices = data.indices!;
      expect(positions.length).toBeGreaterThan(0);
      expect(normals.length).toBe(positions.length);
      expect(uvs.length / 2).toBe(positions.length / 3);
      expect(indices.length % 3).toBe(0);
      // 3 crossed planes × 7 segments × 4 quad verts + 4 cap verts = 88.
      expect(positions.length / 3).toBe(88);
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < positions.length; i += 3) {
        minX = Math.min(minX, positions[i]!);
        maxX = Math.max(maxX, positions[i]!);
        minY = Math.min(minY, positions[i + 1]!);
        maxY = Math.max(maxY, positions[i + 1]!);
      }
      for (let i = 0; i < normals.length; i += 3) {
        expect(Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!)).toBeCloseTo(1, 4);
      }
      let minV = Infinity;
      let maxV = -Infinity;
      for (let i = 1; i < uvs.length; i += 2) {
        minV = Math.min(minV, uvs[i]!);
        maxV = Math.max(maxV, uvs[i]!);
      }
      expect(minV).toBeCloseTo(0, 3);
      expect(maxV).toBeCloseTo(1, 3);
      bounds.set(species, { w: maxX - minX, h: maxY - minY });
    }
    const oak = bounds.get('oak')!;
    const poplar = bounds.get('poplar')!;
    expect(poplar.h).toBeGreaterThan(oak.h);
    expect(poplar.w).toBeLessThan(oak.w * 0.65);
    expect(bounds.get('willow')!.w).toBeGreaterThan(bounds.get('birch')!.w);
    expect(bounds.get('linden')!.w).toBeGreaterThan(bounds.get('spruce')!.w);
  });

  test('trunk template is a tapered 6-sided trunk with two angled branches', () => {
    const data = buildTrunkVertexData();
    const positions = data.positions!;
    const normals = data.normals!;
    expect(positions.length).toBeGreaterThan(200);
    expect(normals.length).toBe(positions.length);
    expect(data.uvs!.length / 2).toBe(positions.length / 3);
    let maxX = 0;
    let maxY = 0;
    for (let i = 0; i < positions.length; i += 3) {
      maxX = Math.max(maxX, Math.abs(positions[i]!));
      maxY = Math.max(maxY, positions[i + 1]!);
    }
    expect(maxY).toBeGreaterThan(4);
    // Branch tips reach into the crown, beyond the trunk radius.
    expect(maxX).toBeGreaterThan(1.1);
    for (let i = 0; i < normals.length; i += 3) {
      expect(Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!)).toBeCloseTo(1, 4);
    }
  });

  test('VolumetricFoliagePlugin injects wind, edge fade, volume normals and translucency', () => {
    const scene = new Scene(new NullEngine());
    try {
      const material = new PBRMaterial('foliage-test', scene);
      const plugin = new VolumetricFoliagePlugin(material);
      const defines: Record<string, unknown> = {};
      plugin.prepareDefines(defines);
      expect(defines[TREE_FOLIAGE_DEFINE]).toBe(true);
      const samplers: string[] = [];
      plugin.getSamplers(samplers);
      expect(samplers).toContain('bellVolNormalTex');
      expect(samplers).toContain('bellLeafNormalTex');
      const uniforms = plugin.getUniforms();
      expect(uniforms.ubo?.map(u => u.name)).toEqual(['bellTreeTime', 'bellTreeSun']);
      const vertex = plugin.getCustomCode('vertex')!;
      expect(vertex.CUSTOM_VERTEX_UPDATE_WORLDPOS).toContain('bellTreeTime');
      expect(vertex.CUSTOM_VERTEX_UPDATE_WORLDPOS).toContain('positionUpdated.y');
      const fragment = plugin.getCustomCode('fragment')!;
      expect(fragment.CUSTOM_FRAGMENT_UPDATE_ALPHA).toContain('smoothstep(0.2, 0.5, facing)');
      expect(fragment.CUSTOM_FRAGMENT_UPDATE_ALPHA).toContain('ALPHATESTVALUE');
      // A cutout can discard a fragment but must not expose the page behind the canvas.
      expect(fragment.CUSTOM_FRAGMENT_UPDATE_ALPHA).toMatch(
        /if \(alpha < ALPHATESTVALUE\) discard;[\s\S]*?#ifndef ALPHABLEND\s+alpha = 1\.0;\s+#endif/,
      );
      expect(fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS).toContain('bellVolNormalTex');
      expect(fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS).toContain('bellLeafNormalTex');
      expect(fragment.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('bellTreeSun');
      expect(material.pluginManager?.getPlugin(TREE_FOLIAGE_PLUGIN_NAME)).toBe(plugin);
    } finally {
      scene.dispose();
    }
  });

  test('setVolumeNormal and setLeafNormal swap plugin texture references', () => {
    const scene = new Scene(new NullEngine());
    try {
      const material = new PBRMaterial('foliage-swap-test', scene);
      const make = (): RawTexture =>
        new RawTexture(
          new Uint8Array(4 * 4 * 4).fill(128),
          4,
          4,
          Constants.TEXTUREFORMAT_RGBA,
          scene,
        );
      const volumeA = make();
      const leafA = make();
      const plugin = new VolumetricFoliagePlugin(material, {
        volumeNormal: volumeA,
        leafNormal: leafA,
      });
      const internal = plugin as unknown as {
        _volumeNormal: RawTexture | null;
        _leafNormal: RawTexture | null;
      };
      expect(internal._volumeNormal).toBe(volumeA);
      expect(internal._leafNormal).toBe(leafA);
      const volumeB = make();
      const leafB = make();
      plugin.setVolumeNormal(volumeB);
      plugin.setLeafNormal(leafB);
      expect(internal._volumeNormal).toBe(volumeB);
      expect(internal._leafNormal).toBe(leafB);
      plugin.setVolumeNormal(null);
      plugin.setLeafNormal(null);
      expect(internal._volumeNormal).toBeNull();
      expect(internal._leafNormal).toBeNull();
    } finally {
      scene.dispose();
    }
  });
});

describe('CityTreeSystem', () => {
  function sampleManifest(): TreesManifest {
    return {
      format: 'bell-trees',
      version: 1,
      species: [...TREE_SPECIES],
      trees: [
        [0, 0, 0, 1, 1, 0], // oak near origin
        [30, 0, 20, 1.1, 1, 0.6], // second oak, same sector/species
        [700, 0, 0, 0.95, 0, 0], // spruce in sector 1
        [1700, 0, 0, 1.05, 2, 0], // poplar in sector 3
        [3100, 0, 0, 1.1, 3, 0], // birch in sector 6
      ],
    };
  }

  test('partitions trees into 512 m × species sectors with ThinInstance buffers and metadata', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const system = createCityTreeSystem(scene, sampleManifest());
      const sectorMeshes = scene.meshes.filter(
        m => (m.metadata as { volumetricTree?: unknown } | null)?.volumetricTree === true,
      );
      // 5 trees across 4 species/sector groups -> crown + trunk per group.
      expect(sectorMeshes.length).toBe(8);
      expect(system.shadowCasters().length).toBe(sectorMeshes.length);
      for (const mesh of system.shadowCasters()) {
        expect((mesh.metadata as { volumetricTree?: unknown }).volumetricTree).toBe(true);
      }
      let totalInstances = 0;
      for (const mesh of sectorMeshes) {
        const m = mesh as Mesh;
        expect(m.thinInstanceCount).toBeGreaterThan(0);
        expect(m.hasThinInstances).toBe(true);
        totalInstances += m.thinInstanceCount;
      }
      // Crown + trunk instances for all 5 trees.
      expect(totalInstances).toBe(10);
      const oakCell = scene.getMeshByName('volumetric-trees/crown/oak/0_0') as Mesh | null;
      expect(oakCell).not.toBeNull();
      expect(oakCell!.thinInstanceCount).toBe(2);
      const oakMaterial = oakCell!.material as PBRMaterial;
      expect(oakMaterial).toBeInstanceOf(PBRMaterial);
      expect(oakMaterial.transparencyMode).toBe(Material.MATERIAL_ALPHATEST);
      expect(oakMaterial.alphaCutOff).toBe(TREE_ALPHA_CUTOFF);
      expect(oakMaterial.backFaceCulling).toBe(false);
      expect(oakMaterial.twoSidedLighting).toBe(true);
      expect(oakMaterial.roughness).toBeCloseTo(0.88, 2);
      expect(oakMaterial.metallic).toBe(0);
      expect(oakMaterial.pluginManager?.getPlugin(TREE_FOLIAGE_PLUGIN_NAME)).toBeDefined();
      const birchTrunk = scene.getMeshByName('volumetric-trees/trunk/birch/6_0') as Mesh | null;
      expect(birchTrunk).not.toBeNull();
      expect(birchTrunk!.material!.name).toBe('tree_bark_birch');
      // Sector constant is 512 m.
      expect(SECTOR_M).toBe(512);
      // New meshes are not mistaken for legacy GLB trees.
      expect(isLegacyGlbTreeMesh(oakCell!)).toBe(false);
      system.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('setQuality and setCameraPos cull distant sectors at 450 / 1400 / 2400 m', () => {
    const scene = new Scene(new NullEngine());
    try {
      const system = createCityTreeSystem(scene, sampleManifest());
      const enabledOf = (name: string): boolean => {
        const mesh = scene.getMeshByName(name) as Mesh | null;
        expect(mesh).not.toBeNull();
        return mesh!.isEnabled();
      };
      const near = 'volumetric-trees/crown/oak/0_0';
      const m700 = 'volumetric-trees/crown/spruce/1_0';
      const m1700 = 'volumetric-trees/crown/poplar/3_0';
      const m3100 = 'volumetric-trees/crown/birch/6_0';

      system.setCameraPos(0, 0);
      system.setQuality('low');
      expect(enabledOf(near)).toBe(true);
      expect(enabledOf(m700)).toBe(false);
      expect(enabledOf(m1700)).toBe(false);

      system.setQuality('medium');
      expect(enabledOf(near)).toBe(true);
      expect(enabledOf(m700)).toBe(true);
      expect(enabledOf(m1700)).toBe(false);

      system.setQuality('high');
      expect(enabledOf(m700)).toBe(true);
      expect(enabledOf(m1700)).toBe(true);
      expect(enabledOf(m3100)).toBe(false);

      system.setCameraPos(3100, 0);
      system.setQuality('high');
      expect(enabledOf(near)).toBe(false);
      expect(enabledOf(m3100)).toBe(true);
      system.dispose();
    } finally {
      scene.dispose();
    }
  });

  test('dispose removes sector meshes, materials, textures and observables cleanly', async () => {
    const scene = new Scene(new NullEngine());
    try {
      const beforeObservers = scene.onBeforeRenderObservable.observers.length;
      const system = createCityTreeSystem(scene, sampleManifest());
      expect(
        scene.meshes.some(m => (m.metadata as { volumetricTree?: unknown })?.volumetricTree),
      ).toBe(true);
      expect(scene.materials.length).toBeGreaterThan(0);
      expect(scene.textures.length).toBeGreaterThan(0);
      expect(scene.onBeforeRenderObservable.observers.length).toBe(beforeObservers + 1);

      system.dispose();
      expect(
        scene.meshes.some(m => (m.metadata as { volumetricTree?: unknown })?.volumetricTree),
      ).toBe(false);
      expect(scene.materials.length).toBe(0);
      // PBR creates one shared EnvironmentBRDF texture on the scene; every tree texture is gone.
      expect(scene.textures.filter(t => (t.name ?? '').startsWith('tree_')).length).toBe(0);
      // Dark bark binds the procedural normal map; birch remains procedural as well.
      // Babylon defers observer removal to the next tick.
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(scene.onBeforeRenderObservable.observers.length).toBe(beforeObservers);
      expect(system.shadowCasters().length).toBe(0);
      // Idempotent.
      system.dispose();
    } finally {
      scene.dispose();
    }
  });

  test('NullEngine stays 100% procedural with no browser texture loads', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const g = globalThis as unknown as { window?: unknown; Image?: unknown };
    const hadWindow = 'window' in g;
    const hadImage = 'Image' in g;
    const prevWindow = g.window;
    const prevImage = g.Image;
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls++;
      throw new Error('offline');
    }) as unknown as typeof fetch;
    g.window = {};
    g.Image = class {};
    try {
      expect(canLoadBrowserAssets(scene)).toBe(false);
      const system = createCityTreeSystem(scene, sampleManifest());
      expect(fetchCalls).toBe(0);
      const treeTextures = scene.textures.filter(t => (t.name ?? '').startsWith('tree_'));
      expect(treeTextures.length).toBeGreaterThan(0);
      for (const texture of treeTextures) expect(texture).toBeInstanceOf(RawTexture);
      expect(scene.textures.some(t => (t.name ?? '').endsWith('_asset'))).toBe(false);
      const oakCell = scene.getMeshByName('volumetric-trees/crown/oak/0_0') as Mesh | null;
      expect(oakCell).not.toBeNull();
      const darkTrunk = scene.getMeshByName('volumetric-trees/trunk/oak/0_0') as Mesh | null;
      expect(darkTrunk).not.toBeNull();
      const bark = darkTrunk!.material as PBRMaterial;
      expect(bark.bumpTexture).toBeInstanceOf(RawTexture);
      const plugin = oakCell!.material!.pluginManager?.getPlugin(
        TREE_FOLIAGE_PLUGIN_NAME,
      ) as unknown as {
        _volumeNormal: RawTexture;
        _leafNormal: RawTexture;
      };
      expect(plugin._volumeNormal).toBeInstanceOf(RawTexture);
      expect(plugin._leafNormal).toBeInstanceOf(RawTexture);
      system.dispose();
      expect(scene.textures.filter(t => (t.name ?? '').startsWith('tree_')).length).toBe(0);
    } finally {
      if (hadWindow) g.window = prevWindow;
      else delete g.window;
      if (hadImage) g.Image = prevImage;
      else delete g.Image;
      scene.dispose();
      engine.dispose();
    }
  });

  test('isLegacyGlbTreeMesh recognises exporter and merged batch names', () => {
    expect(
      isLegacyGlbTreeMesh({ name: 'static/okhtyrka/tree_canopy_a', material: { name: 'plain' } }),
    ).toBe(true);
    expect(isLegacyGlbTreeMesh({ name: 'cards', material: { name: 'foliage_tree' } })).toBe(true);
    expect(isLegacyGlbTreeMesh({ name: 'trunk', material: { name: 'tree_trunk' } })).toBe(true);
    expect(isLegacyGlbTreeMesh({ name: 'static/okhtyrka/tree_birch_2' })).toBe(true);
    // Merged outdoor batch names/material names still carry the source family.
    expect(
      isLegacyGlbTreeMesh({
        name: 'outdoor/batch/c0_0/0',
        material: { name: 'tree_canopy/outdoor-batch' },
      }),
    ).toBe(true);
    // New volumetric meshes/materials and unrelated scene objects stay false.
    expect(
      isLegacyGlbTreeMesh({
        name: 'volumetric-trees/crown/oak/0_0',
        material: { name: 'tree_foliage_oak' },
      }),
    ).toBe(false);
    expect(isLegacyGlbTreeMesh({ name: 'house', material: { name: 'house_brick_red' } })).toBe(
      false,
    );
    expect(isLegacyGlbTreeMesh({ name: null, material: null })).toBe(false);
    expect(isLegacyGlbTreeMesh({})).toBe(false);
  });

  test('loadCityTrees handles a manifest and resolves null on 404/network errors', async () => {
    const scene = new Scene(new NullEngine());
    try {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify(sampleManifest()), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })) as unknown as typeof fetch;
      const loaded = await loadCityTrees(scene, '/trees.json');
      expect(loaded).not.toBeNull();
      expect(loaded!.shadowCasters().length).toBeGreaterThan(0);
      loaded!.dispose();

      globalThis.fetch = (async () =>
        new Response('missing', { status: 404 })) as unknown as typeof fetch;
      expect(await loadCityTrees(scene, '/missing-trees.json')).toBeNull();

      globalThis.fetch = (async () => {
        throw new Error('offline');
      }) as unknown as typeof fetch;
      expect(await loadCityTrees(scene, '/trees.json')).toBeNull();
    } finally {
      scene.dispose();
    }
  });
});
