import { describe, expect, test } from 'bun:test';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Constants } from '@babylonjs/core/Engines/constants';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Scene } from '@babylonjs/core/scene';
import {
  GROUND_PBR_LAYERS,
  GROUND_PBR_SIZE,
  buildGroundLayerPixels,
  canLoadBrowserAssets,
  getGroundPbrTextures,
  rasterizeTileGroundMask,
  type GroundPbrLayer,
  type TileGroundMaskOptions,
} from '../../src/render/city-ground-pbr';

const PBR_ROOT = fileURLToPath(new URL('../../public/assets/zp-pbr/', import.meta.url));

function expectOpenAsset(relPath: string): Buffer {
  const full = PBR_ROOT + relPath;
  expect(statSync(full).size).toBeGreaterThan(0);
  return readFileSync(full);
}

const LAYER_ROUGHNESS: Record<GroundPbrLayer, readonly [number, number]> = {
  asphalt: [0.76, 0.94],
  paving: [0.8, 0.95],
  dirt: [0.9, 0.98],
  grass: [0.86, 0.96],
  sand: [0.42, 0.86],
};

const pixels = new Map<GroundPbrLayer, Uint8Array>();
function layerPixels(layer: GroundPbrLayer): Uint8Array {
  let data = pixels.get(layer);
  if (!data) {
    data = buildGroundLayerPixels(layer);
    pixels.set(layer, data);
  }
  return data;
}

function channelStats(data: Uint8Array, channel: number): { mean: number; variance: number } {
  const count = data.length / 4;
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < count; i++) {
    const v = data[i * 4 + channel]!;
    sum += v;
    sumSq += v * v;
  }
  const mean = sum / count;
  return { mean, variance: sumSq / count - mean * mean };
}

function axisDelta(data: Uint8Array, size: number, axis: 'x' | 'y', a: number, b: number): number {
  let sum = 0;
  const lines = size * 4;
  for (let k = 0; k < size; k++) {
    for (let ch = 0; ch < 4; ch++) {
      const first = axis === 'x' ? data[(k * size + a) * 4 + ch]! : data[(a * size + k) * 4 + ch]!;
      const last = axis === 'x' ? data[(k * size + b) * 4 + ch]! : data[(b * size + k) * 4 + ch]!;
      sum += Math.abs(first - last);
    }
  }
  return sum / lines;
}

describe('city ground PBR layers', () => {
  test('exports the five layer names and a 256 tile size', () => {
    expect([...GROUND_PBR_LAYERS]).toEqual(['asphalt', 'paving', 'dirt', 'grass', 'sand']);
    expect(GROUND_PBR_SIZE).toBe(256);
  });

  test('buildGroundLayerPixels is deterministic and honours a custom size', () => {
    const a = buildGroundLayerPixels('paving');
    const b = buildGroundLayerPixels('paving');
    expect(a).toEqual(b);
    expect(buildGroundLayerPixels('paving', 32).length).toBe(32 * 32 * 4);
  });

  for (const layer of GROUND_PBR_LAYERS) {
    test(`${layer}: packed RGBA size, seamless borders, normals and roughness profile`, () => {
      const size = GROUND_PBR_SIZE;
      const data = layerPixels(layer);
      expect(data.length).toBe(size * size * 4);

      // Opposite borders are as smooth as neighbouring interior texels (tileable wrap).
      const half = size >> 1;
      const borderX = axisDelta(data, size, 'x', 0, size - 1);
      const borderY = axisDelta(data, size, 'y', 0, size - 1);
      const interiorX = axisDelta(data, size, 'x', half, half + 1);
      const interiorY = axisDelta(data, size, 'y', half, half + 1);
      expect(borderX).toBeLessThan(35);
      expect(borderY).toBeLessThan(35);
      expect(borderX).toBeLessThan(interiorX * 1.5 + 2);
      expect(borderY).toBeLessThan(interiorY * 1.5 + 2);

      // Tangent-space normals centre near 128 with real gradient variation.
      const normalX = channelStats(data, 0);
      const normalY = channelStats(data, 1);
      expect(Math.abs(normalX.mean - 128)).toBeLessThan(10);
      expect(Math.abs(normalY.mean - 128)).toBeLessThan(10);
      expect(normalX.variance).toBeGreaterThan(4);
      expect(normalY.variance).toBeGreaterThan(4);

      // Roughness is linear in B and stays inside the layer's designed range.
      const [low, high] = LAYER_ROUGHNESS[layer];
      let minRough = 255;
      let maxRough = 0;
      for (let i = 0; i < size * size; i++) {
        const b = data[i * 4 + 2]!;
        if (b < minRough) minRough = b;
        if (b > maxRough) maxRough = b;
      }
      expect(minRough / 255).toBeGreaterThanOrEqual(low - 0.5 / 255);
      expect(maxRough / 255).toBeLessThanOrEqual(high + 0.5 / 255);
      expect(maxRough - minRough).toBeGreaterThan(8);

      // Alpha carries non-trivial micro-height detail.
      expect(channelStats(data, 3).variance).toBeGreaterThan(1);
    });
  }
});

describe('verified open-license ground/wall assets', () => {
  test('Poly Haven ground and wall WebPs, credits and license exist and are non-empty', () => {
    const expected = [
      'ground/asphalt_diff.webp',
      'ground/asphalt_nor.webp',
      'ground/asphalt_nr.webp',
      'ground/paving_diff.webp',
      'ground/paving_nor.webp',
      'ground/paving_nr.webp',
      'ground/grass_diff.webp',
      'ground/grass_nor.webp',
      'ground/grass_nr.webp',
      'ground/dirt_diff.webp',
      'ground/dirt_nor.webp',
      'ground/dirt_nr.webp',
      'ground/sand_diff.webp',
      'ground/sand_nor.webp',
      'ground/sand_nr.webp',
      'walls/red_plaster_weathered_diff.webp',
      'walls/red_plaster_weathered_nor.webp',
      'walls/grey_plaster_02_diff.webp',
      'walls/grey_plaster_02_nor.webp',
    ];
    for (const rel of expected) {
      const bytes = expectOpenAsset(rel);
      expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
    }
    const credits = expectOpenAsset('POLY-HAVEN-CREDITS.txt').toString('utf8');
    expect(credits).toContain('CC0 1.0');
    for (const id of ['worn_asphalt', 'cracked_concrete', 'leafy_grass', 'park_dirt', 'sand_01']) {
      expect(credits).toContain(`https://polyhaven.com/a/${id}`);
    }
    const license = expectOpenAsset('STREETS-GL-LICENSE.txt').toString('utf8');
    expect(license).toContain('MIT');
  });
});

describe('getGroundPbrTextures', () => {
  test('WebGL 1 never binds an unsupported array texture target', () => {
    const engine = new NullEngine();
    Object.defineProperty(engine, 'webGLVersion', { value: 1 });
    let calls = 0;
    engine.createRawTexture2DArray = () => {
      calls++;
      throw new Error('No array textures');
    };
    try {
      const tiles = getGroundPbrTextures(new Scene(engine));
      expect(calls).toBe(0);
      expect(tiles.array).toBeNull();
      expect(tiles.layers.asphalt).toBeInstanceOf(RawTexture);
      tiles.dispose();
    } finally {
      engine.dispose();
    }
  });

  test('caches per scene, exposes wrapped linear layer tiles and disposes cleanly', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const first = getGroundPbrTextures(scene);
    expect(getGroundPbrTextures(scene)).toBe(first);
    expect(Object.keys(first.layers).sort()).toEqual([...GROUND_PBR_LAYERS].sort());
    expect(first.array).toBeNull();
    expect(first.detailDiffuse).toEqual({});
    expect(first.detailNormalRoughness).toEqual({});
    for (const layer of GROUND_PBR_LAYERS) {
      const texture = first.layers[layer];
      expect(texture).toBeInstanceOf(RawTexture);
      expect(texture.name).toBe(`city-ground-${layer}`);
      expect(texture.wrapU).toBe(Constants.TEXTURE_WRAP_ADDRESSMODE);
      expect(texture.wrapV).toBe(Constants.TEXTURE_WRAP_ADDRESSMODE);
      expect(texture.gammaSpace).toBe(false);
      expect(texture.samplingMode).toBe(Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
    }

    first.dispose();
    first.dispose();
    const second = getGroundPbrTextures(scene);
    expect(second).not.toBe(first);
    expect(second.layers.asphalt).not.toBe(first.layers.asphalt);
    second.dispose();
    scene.dispose();
    engine.dispose();
  });

  test('external texture or scene dispose clears the cache and releases siblings', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const first = getGroundPbrTextures(scene);
    let disposed = 0;
    for (const layer of GROUND_PBR_LAYERS) {
      first.layers[layer].onDisposeObservable.add(() => {
        disposed++;
      });
    }
    first.layers.grass.dispose();
    expect(disposed).toBe(GROUND_PBR_LAYERS.length);
    const second = getGroundPbrTextures(scene);
    expect(second).not.toBe(first);
    expect(disposed).toBe(GROUND_PBR_LAYERS.length);
    disposed = 0;
    for (const layer of GROUND_PBR_LAYERS) {
      second.layers[layer].onDisposeObservable.add(() => {
        disposed++;
      });
    }
    scene.dispose();
    expect(disposed).toBe(GROUND_PBR_LAYERS.length);
    engine.dispose();
  });

  test('NullEngine stays procedural and never starts detail texture loads', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const g = globalThis as unknown as { window?: unknown; Image?: unknown };
    const hadWindow = 'window' in g;
    const hadImage = 'Image' in g;
    const prevWindow = g.window;
    const prevImage = g.Image;
    g.window = {};
    g.Image = class {};
    try {
      expect(canLoadBrowserAssets(scene)).toBe(false);
      const handle = getGroundPbrTextures(scene);
      expect(handle.detailDiffuse).toEqual({});
      expect(handle.detailNormalRoughness).toEqual({});
      const named = scene.textures.filter(t => (t.name ?? '').startsWith('city-ground-'));
      expect(named.length).toBe(GROUND_PBR_LAYERS.length);
      for (const texture of named) expect(texture).toBeInstanceOf(RawTexture);
      handle.dispose();
      expect(scene.textures.filter(t => (t.name ?? '').startsWith('city-ground-')).length).toBe(0);
      expect(handle.detailDiffuse).toEqual({});
      expect(handle.detailNormalRoughness).toEqual({});
    } finally {
      if (hadWindow) g.window = prevWindow;
      else delete g.window;
      if (hadImage) g.Image = prevImage;
      else delete g.Image;
      scene.dispose();
      engine.dispose();
    }
  });
});

describe('rasterizeTileGroundMask', () => {
  const size = 128; // 32 m at 4 px/m
  const opts: TileGroundMaskOptions = {
    originX: 0,
    originZ: 0,
    tileSizeM: 32,
    pxPerM: 4,
    roads: [
      {
        pts: [
          [-4, 8],
          [36, 8],
        ],
        width: 6.25,
        kind: 'residential',
      },
    ],
    areas: [
      {
        pts: [
          [12, 18],
          [18, 18],
          [18, 20],
          [12, 20],
        ],
        kind: 'sidewalk',
      },
      {
        pts: [
          [20, 20],
          [28, 20],
          [28, 26],
          [22, 26],
          [20, 24],
        ],
        kind: 'parking',
      },
      {
        pts: [
          [2, 20],
          [10, 20],
          [10, 26],
          [2, 26],
        ],
        kind: 'sand',
      },
    ],
  };

  function pixel(data: Uint8Array, px: number, py: number): [number, number, number, number] {
    const i = (py * size + px) * 4;
    return [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!];
  }

  test('produces deterministic RGBA8 mask of the requested resolution', () => {
    const mask = rasterizeTileGroundMask(opts);
    expect(mask.length).toBe(size * size * 4);
    expect(rasterizeTileGroundMask(opts)).toEqual(mask);
  });

  test('paints grass base, anti-aliased asphalt road and concrete margin band', () => {
    const mask = rasterizeTileGroundMask(opts);
    // Off-road pixel keeps the grass weight.
    const grass = pixel(mask, 40, 100);
    expect(grass[0]).toBe(220);
    expect(grass[1]).toBe(0);
    expect(grass[2]).toBe(0);
    expect(grass[3]).toBe(0);
    // Road centreline is asphalt (G).
    const centre = pixel(mask, 64, 32);
    expect(centre[1]).toBe(255);
    expect(centre[0]).toBe(0);
    // Sidewalk margin just outside the carriageway is concrete (B).
    const margin = pixel(mask, 64, 47);
    expect(margin[2]).toBe(255);
    expect(margin[1]).toBe(0);
    // Pixel straddling the road edge is partially covered (anti-aliased).
    const edge = pixel(mask, 64, 44);
    expect(edge[1]).toBeGreaterThan(80);
    expect(edge[1]).toBeLessThan(176);
    expect(edge[2]).toBeGreaterThan(80);
    expect(edge[2]).toBeLessThan(176);
  });

  test('paints sidewalk/pedestrian areas in B and sand areas in A', () => {
    const mask = rasterizeTileGroundMask(opts);
    const sidewalk = pixel(mask, 60, 76);
    expect(sidewalk[2]).toBe(255);
    expect(sidewalk[0]).toBe(0);
    const parking = pixel(mask, 96, 92);
    expect(parking[2]).toBe(255);
    expect(parking[0]).toBe(0);
    const sand = pixel(mask, 24, 92);
    expect(sand[3]).toBe(255);
    expect(sand[0]).toBe(0);
    expect(sand[1]).toBe(0);
    expect(sand[2]).toBe(0);
  });
});
