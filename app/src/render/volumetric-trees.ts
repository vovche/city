// Volumetric Okhtyrka trees: pure-Uint8Array procedural foliage/bark atlases, crossed-card crown
// geometry, a PBR foliage plugin (wind sway, card-edge fade, rounded-crown lighting normals,
// backlit leaf translucency) and a spatial-cell thin-instance CityTreeSystem. Textures never touch
// a canvas, so the module builds identically in the browser and in bun/NullEngine tests.
import { Constants } from '@babylonjs/core/Engines/constants';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { CITY_FULL_SUN } from './city-sky';
import { cityArt } from './okh-art/textures';
import type { Quality } from './quality-levels';
import { TreeFogPlugin, type TreeRangeState } from './tree-fog-plugin';
import { createTreeSprigs } from './tree-sprigs';

export const TREE_SPECIES = ['spruce', 'oak', 'poplar', 'birch', 'linden', 'willow'] as const;
export type TreeSpecies = (typeof TREE_SPECIES)[number];

export interface TreesManifest {
  format: 'bell-trees';
  version: 1;
  species: readonly string[];
  trees: readonly (readonly [number, number, number, number, number, number])[];
}

export const SECTOR_M = 512;
export const TREE_FOLIAGE_PLUGIN_NAME = 'BellVolumetricFoliage';
export const TREE_FOLIAGE_DEFINE = 'BELL_TREE_FOLIAGE';
export const TREE_ALPHA_CUTOFF = 0.32;
/** Foliage card atlas edge, px (Streets GL cards and the procedural fallback scale alike). */
const TREE_ATLAS_SIZE_PX = 512;
/** Alpha gain per mip level so far crowns keep their coverage (see TREE_ALPHA_GLSL). */
const TREE_MIP_ALPHA_GAIN = 0.35;
/** Mip level where the gain starts: nearer crowns keep their crisp leaf fringe. */
const TREE_MIP_ALPHA_START = 1.5;
/** Leaves have little grazing specular; full Fresnel paints far crowns sky-blue-grey. */
const TREE_FOLIAGE_F0_FACTOR = 0.35;
export const TREE_ACTIVE_DISTANCE_M: Record<Quality, number> = {
  low: 450,
  medium: 1400,
  high: 2400,
};

const TREE_PBR_ASSET_ROOT = '/assets/zp-pbr/trees/';

type BarkMaterialKind = 'birch' | 'dark' | 'willow' | 'poplar';

/** NB3 bark applies to willow and poplar trunks only; birch and other species keep their bark. */
const BARK_MATERIAL_KIND: Record<TreeSpecies, BarkMaterialKind> = {
  spruce: 'dark',
  oak: 'dark',
  poplar: 'poplar',
  birch: 'birch',
  linden: 'dark',
  willow: 'willow',
};

const BARK_ART_KEY: Partial<Record<BarkMaterialKind, string>> = {
  willow: 'mat-willow-bark',
  poplar: 'mat-poplar-bark',
};

/** Streets GL foliage atlas per species (MIT, fetched into public/assets/zp-pbr/trees). */
const TREE_FOLIAGE_ASSET: Record<TreeSpecies, string> = {
  spruce: 'fir',
  oak: 'oak',
  poplar: 'beech',
  birch: 'linden1',
  linden: 'linden0',
  willow: 'linden1',
};

/** True only for a real browser image backend; NullEngine/offline tests stay procedural. */
export function canLoadBrowserAssets(scene: Scene): boolean {
  const engine = scene.getEngine();
  // NullEngine inherits ThinEngine.getClassName(), so also check its constructor name.
  return (
    typeof window !== 'undefined' &&
    typeof Image !== 'undefined' &&
    engine.getClassName() !== 'NullEngine' &&
    engine.constructor.name !== 'NullEngine'
  );
}

// ---------------------------------------------------------------------------------------------
// Deterministic noise helpers (integer hash: identical bytes in every JS engine)
// ---------------------------------------------------------------------------------------------

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

function hash2(ix: number, iy: number, seed: number): number {
  let h =
    Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function fbm(x: number, y: number, seed: number, octaves = 3): number {
  let sum = 0;
  let weight = 0;
  let amp = 1;
  let freq = 1;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(x * freq, y * freq, seed + o * 37) * amp;
    weight += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / weight;
}

// ---------------------------------------------------------------------------------------------
// Pure procedural textures
// ---------------------------------------------------------------------------------------------

/** RGBA8 spherical volume normal map (`tree_volume_normal`): rounded botanical dome. */
export function buildVolumeNormalPixels(size = 128): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    const v = ((py + 0.5) / size) * 2 - 1;
    for (let px = 0; px < size; px++) {
      const u = ((px + 0.5) / size) * 2 - 1;
      let x = u * 0.96;
      let y = v * 0.96;
      const r2 = x * x + y * y;
      let z = Math.sqrt(Math.max(0, 1 - r2));
      if (r2 > 1) {
        const inv = 1 / Math.sqrt(r2);
        x *= inv;
        y *= inv;
        z = 0;
      }
      const i = (py * size + px) * 4;
      out[i] = Math.round(clamp01(x * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round(clamp01(y * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round(clamp01(z * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  return out;
}

type Rgb = readonly [number, number, number];
type Rgb4 = readonly [Rgb, Rgb, Rgb, Rgb];

const FOLIAGE_PALETTES: Record<TreeSpecies, Rgb4> = {
  spruce: [
    [14, 34, 22],
    [30, 68, 38],
    [70, 112, 56],
    [142, 166, 84],
  ],
  oak: [
    [22, 44, 18],
    [52, 88, 32],
    [102, 136, 54],
    [176, 192, 88],
  ],
  poplar: [
    [20, 46, 22],
    [48, 90, 38],
    [98, 138, 58],
    [164, 188, 90],
  ],
  birch: [
    [30, 54, 24],
    [72, 106, 44],
    [128, 156, 66],
    [190, 206, 104],
  ],
  linden: [
    [18, 46, 20],
    [44, 92, 36],
    [92, 138, 52],
    [160, 190, 80],
  ],
  willow: [
    [30, 54, 28],
    [68, 102, 46],
    [116, 150, 72],
    [178, 198, 108],
  ],
};

const SpeciesSeed: Record<TreeSpecies, number> = {
  spruce: 1100,
  oak: 2300,
  poplar: 3500,
  birch: 4700,
  linden: 5900,
  willow: 7100,
};

function sobelLeafNormal(height: Float32Array, size: number, strength: number): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number): number => {
    const cx = x < 0 ? 0 : x >= size ? size - 1 : x;
    const cy = y < 0 ? 0 : y >= size ? size - 1 : y;
    return height[cy * size + cx]!;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = x - 1;
      const xp = x + 1;
      const ym = y - 1;
      const yp = y + 1;
      const tl = sample(xm, ym);
      const t = sample(x, ym);
      const tr = sample(xp, ym);
      const l = sample(xm, y);
      const r = sample(xp, y);
      const bl = sample(xm, yp);
      const b = sample(x, yp);
      const br = sample(xp, yp);
      const gx = tr + 2 * r + br - (tl + 2 * l + bl);
      const gy = bl + 2 * b + br - (tl + 2 * t + tr);
      let nx = clamp(-gx * strength, -1.15, 1.15);
      let ny = clamp(-gy * strength, -1.15, 1.15);
      let nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const i = (y * size + x) * 4;
      out[i] = Math.round((nx * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  return out;
}

interface FoliageSample {
  density: number;
  shade: number;
  detail: number;
}

function oakLobes(seed: number): readonly Rgb[] {
  const lobes: Rgb[] = [[0, 0.5, 0.5]];
  for (let i = 0; i < 14; i++) {
    const angle = i * 2.399963 + 0.4;
    const radius = 0.2 + 0.5 * Math.sqrt((i + 0.5) / 14);
    lobes.push([
      Math.cos(angle) * radius * 0.82,
      0.5 + Math.sin(angle) * radius * 0.36,
      0.24 + 0.1 * hash2(i, 7, seed),
    ]);
  }
  return lobes;
}

function foliageSample(
  species: TreeSpecies,
  x: number,
  y: number,
  u: number,
  v: number,
  seed: number,
  lobes: readonly Rgb[],
): FoliageSample {
  const macro = fbm(u * 3.1 + 0.7, v * 3.1 + 0.3, seed, 3);
  const mid = fbm(u * 7.2, v * 7.2, seed + 13, 2);
  const fine = valueNoise(u * 34, v * 34, seed + 29);
  const speck = valueNoise(u * 71 + 3.1, v * 71 - 1.7, seed + 41);
  const coreLight = smoothstep(0.16, 0.88, Math.hypot(x, (y - 0.5) * 1.02));

  if (species === 'spruce') {
    const width = 0.95 * Math.pow(Math.max(0, 1 - y), 0.9) + 0.018;
    const ax = Math.abs(x) / width;
    const env = 1 - smoothstep(0.86, 1.02, ax + (mid - 0.5) * 0.3);
    const phase = (y + Math.abs(x) * 0.17) * 7.4 + x * 0.35;
    const p = phase - Math.floor(phase);
    const tier = 1 - Math.abs(p * 2 - 1);
    const tierMask = smoothstep(0.3, 0.56, tier + (mid - 0.5) * 0.42);
    const needles = smoothstep(
      0.34,
      0.66,
      fine * 0.65 + speck * 0.35 + 0.15 * Math.sin(x * 110 + y * 45),
    );
    const spine = 1 - smoothstep(0.04, 0.15, Math.abs(x));
    const core =
      (1 - smoothstep(0.17, 0.38, Math.abs(x))) *
      smoothstep(0.05, 0.2, y) *
      (1 - smoothstep(0.8, 0.95, y));
    let density =
      env * Math.max(tierMask * (0.68 + 0.32 * needles), spine * 0.86) * (0.78 + 0.24 * macro);
    density = Math.max(density, core * 0.95);
    density *= smoothstep(0.01, 0.035, y) * (1 - smoothstep(0.975, 0.998, y));
    const outer = clamp01(Math.abs(x) / (width + 0.05));
    let shade = 0.28 + 0.32 * outer + 0.2 * tier + 0.22 * (mid - 0.5) + 0.2 * (y - 0.45);
    shade = clamp01(shade * (0.58 + 0.42 * coreLight) + 0.1 * (fine - 0.5));
    return { density: clamp01(density), shade, detail: clamp01(tier * 0.55 + needles * 0.45) };
  }

  if (species === 'oak') {
    let lobeField = 0;
    for (const [lx, ly, lr] of lobes) {
      const q = 1 - Math.hypot((x - lx) * 0.95, y - ly) / lr;
      if (q > lobeField) lobeField = q;
    }
    const r = Math.hypot(x * 0.94, (y - 0.5) / 0.5);
    const env = 1 - smoothstep(0.84, 1.01, r + (mid - 0.5) * 0.24);
    const core = 1 - smoothstep(0.24, 0.55, Math.hypot(x, (y - 0.5) * 1.12));
    const body = Math.max(
      lobeField + 0.12 + (mid - 0.5) * 0.35 + (fine - 0.5) * 0.08,
      core * 0.86 + (mid - 0.5) * 0.1,
    );
    const density = clamp01(env * clamp01(body));
    const outer = smoothstep(0.18, 0.88, r);
    let shade = 0.3 + 0.36 * outer + 0.16 * (y - 0.45) + 0.22 * (mid - 0.5) + 0.12 * (macro - 0.5);
    shade = clamp01(shade * (0.56 + 0.44 * coreLight) + 0.1 * (fine - 0.5));
    return { density, shade, detail: clamp01(lobeField * 0.7 + mid * 0.3) };
  }

  if (species === 'poplar') {
    const flame = Math.pow(
      Math.max(0, Math.sin(Math.PI * Math.min(1, Math.pow(Math.max(0, y), 0.82)))),
      0.85,
    );
    const width = 0.63 * flame + 0.018;
    const ax = Math.abs(x) / width;
    const env = 1 - smoothstep(0.84, 1.03, ax + (mid - 0.5) * 0.26);
    const wave = x * 4.8 + 0.16 * Math.sin(y * 8 + x * 2.5) + 0.06 * Math.sin(y * 17 - x * 4);
    const p = wave - Math.floor(wave);
    const strandCenter = 1 - Math.abs(p * 2 - 1);
    const shoot = smoothstep(0.18, 0.52, strandCenter + (mid - 0.5) * 0.38);
    const core =
      (1 - smoothstep(0.15, 0.36, Math.abs(x))) *
      smoothstep(0.1, 0.24, y) *
      (1 - smoothstep(0.8, 0.94, y));
    const body = Math.max(shoot * 0.86 + 0.14 * macro, core * 0.94);
    let density = env * body;
    density *= smoothstep(0.015, 0.05, y) * (1 - smoothstep(0.965, 0.995, y));
    const outer = clamp01(Math.abs(x) / (width + 0.05));
    let shade = 0.32 + 0.26 * outer + 0.28 * (y - 0.35) + 0.22 * (mid - 0.5) + 0.1 * (fine - 0.5);
    shade = clamp01(shade * (0.58 + 0.42 * coreLight));
    return {
      density: clamp01(density),
      shade,
      detail: clamp01(strandCenter * 0.65 + macro * 0.35),
    };
  }

  if (species === 'birch') {
    const r = Math.hypot(x / 0.84, (y - 0.52) / 0.47);
    const env = 1 - smoothstep(0.82, 1.02, r + (mid - 0.5) * 0.24);
    let twig = 0;
    for (let j = 0; j < 7; j++) {
      const bx = -0.66 + j * 0.22 + (hash2(j, 17, seed) - 0.5) * 0.15;
      const sway =
        Math.sin(y * (5.2 + (j % 3) * 0.8) + j * 1.7) * 0.1 + Math.sin(y * 1.9 + j * 2.3) * 0.05;
      const d = Math.abs(x - (bx + sway)) / (0.045 + 0.015 * (j & 1));
      const t = 1 - smoothstep(0.35, 1.25, d);
      if (t > twig) twig = t;
    }
    const clusterNoise = fbm(u * 10.5, v * 10.5, seed + 23, 2);
    const cluster = smoothstep(
      0.5,
      0.66,
      clusterNoise * 0.78 + mid * 0.22 + 0.1 * (fine - 0.5) + 0.06 * Math.sin(y * 22 + x * 7),
    );
    const core = 1 - smoothstep(0.18, 0.4, Math.hypot(x, (y - 0.5) * 1.25));
    const body = Math.max(cluster * 0.92, twig * 0.78, core * 0.95);
    const density = clamp01(env * body);
    const outer = smoothstep(0.15, 0.9, r);
    let shade = 0.36 + 0.32 * outer + 0.22 * (mid - 0.5) + 0.16 * (macro - 0.5) + 0.12 * (y - 0.5);
    shade = clamp01(shade * (0.54 + 0.46 * coreLight) + 0.1 * (fine - 0.5));
    return { density, shade, detail: clamp01(Math.max(twig, cluster * 0.8)) };
  }

  if (species === 'linden') {
    const r = Math.hypot(x / 0.96, (y - 0.5) / 0.52);
    const angle = Math.atan2(y - 0.5, x);
    const scallop = 0.05 * Math.sin(angle * 9 + 0.7) + 0.035 * Math.sin(angle * 17 - 1.2);
    const env = 1 - smoothstep(0.82, 1, r + scallop + (mid - 0.5) * 0.18);
    const gx = x * 5.2 + 2.5;
    const gy = y * 5.2 + 2.5;
    const cx = Math.floor(gx);
    const cy = Math.floor(gy);
    let leafField = 0;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const ix = cx + ox;
        const iy = cy + oy;
        const px = ix + 0.25 + 0.5 * hash2(ix, iy, seed + 7);
        const py = iy + 0.25 + 0.5 * hash2(ix, iy, seed + 11);
        const dx = gx - px;
        const dy = gy - py;
        const a = Math.atan2(dy, dx);
        const heart = 1 + 0.18 * Math.cos(2 * a) + 0.14 * Math.cos(a + Math.PI / 2);
        const rad = 0.78 * (0.85 + 0.3 * hash2(ix, iy, seed + 13)) * heart;
        const q = 1 - Math.hypot(dx, dy) / rad;
        if (q > leafField) leafField = q;
      }
    }
    const core = 1 - smoothstep(0.42, 0.8, r);
    const body = Math.max(
      leafField * 0.8 + 0.34 + (mid - 0.5) * 0.22,
      core * 0.9 + (mid - 0.5) * 0.12,
    );
    const density = clamp01(env * clamp01(body));
    const outer = smoothstep(0.18, 0.9, r);
    let shade = 0.3 + 0.36 * outer + 0.18 * (y - 0.45) + 0.22 * (mid - 0.5) + 0.1 * (fine - 0.5);
    shade = clamp01(shade * (0.55 + 0.45 * coreLight));
    return { density, shade, detail: clamp01(leafField * 0.6 + macro * 0.4) };
  }

  // willow: weeping wide dome with long vertical drooping fronds
  const dome = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(x) / 0.98, 2)));
  const top = 0.55 + 0.42 * dome;
  const width = 0.98 * Math.pow(Math.max(0.001, y), 0.12);
  const topEnv = 1 - smoothstep(top - 0.09, top + 0.015, y + (mid - 0.5) * 0.08);
  const sideEnv = 1 - smoothstep(width * 0.82, width * 1.03, Math.abs(x) + (mid - 0.5) * 0.12);
  const bottomEnv = smoothstep(0.02, 0.09, y + (mid - 0.5) * 0.08);
  const env = topEnv * sideEnv * bottomEnv;
  const wave = x * 5 + 0.18 * Math.sin(y * 7.5 + x * 2.4) + 0.06 * Math.sin(y * 16 - x * 3.2);
  const p = wave - Math.floor(wave);
  const strandCenter = 1 - Math.abs(p * 2 - 1);
  const strand = smoothstep(0.16, 0.5, strandCenter + (mid - 0.5) * 0.34);
  const core = 1 - smoothstep(0.2, 0.5, Math.hypot(x, (y - 0.68) * 1.35));
  const body = Math.max(strand * 0.94 + 0.08 * (macro - 0.5), core * 0.95);
  const density = clamp01(env * body);
  const outer = clamp01(Math.abs(x) / (width + 0.05));
  let shade = 0.34 + 0.28 * outer + 0.2 * (1 - Math.abs(y - 0.62)) + 0.2 * (mid - 0.5);
  shade = clamp01(shade * (0.6 + 0.4 * coreLight) + 0.1 * (fine - 0.5));
  return { density, shade, detail: clamp01(strandCenter * 0.6 + macro * 0.4) };
}

/** RGBA8 foliage atlas: lush multi-tone leaves/needles, organic alpha gaps and Sobel normal map. */
export function buildFoliageAtlasPixels(
  species: TreeSpecies,
  size = 256,
): { diffuse: Uint8Array; normal: Uint8Array } {
  const diffuse = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const seed = SpeciesSeed[species];
  const pal = FOLIAGE_PALETTES[species];
  const lobes = species === 'oak' ? oakLobes(seed) : [];
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const x = u * 2 - 1;
      const y = v;
      const s = foliageSample(species, x, y, u, v, seed, lobes);
      const idx = py * size + px;
      const alpha = clamp01((s.density - 0.42) / 0.16);
      const shade = clamp01(s.shade);
      const sunK = smoothstep(0.62, 0.94, shade);
      // Three-stop lush ramp plus warm sunlit clusters; darker inner core comes from the shade.
      const t1 = smoothstep(0.06, 0.5, shade);
      const t2 = smoothstep(0.38, 0.8, shade);
      const r1 = mix(pal[0][0], pal[1][0], t1);
      const g1 = mix(pal[0][1], pal[1][1], t1);
      const b1 = mix(pal[0][2], pal[1][2], t1);
      const r2 = mix(r1, pal[2][0], t2);
      const g2 = mix(g1, pal[2][1], t2);
      const b2 = mix(b1, pal[2][2], t2);
      const r3 = mix(r2, pal[3][0], sunK * 0.6);
      const g3 = mix(g2, pal[3][1], sunK * 0.6);
      const b3 = mix(b2, pal[3][2], sunK * 0.6);
      const variation = 0.92 + 0.16 * valueNoise(u * 52, v * 52, seed + 3);
      const i = idx * 4;
      diffuse[i] = Math.round(clamp(r3 * variation, 0, 255));
      diffuse[i + 1] = Math.round(clamp(g3 * variation, 0, 255));
      diffuse[i + 2] = Math.round(clamp(b3 * variation, 0, 255));
      diffuse[i + 3] = Math.round(alpha * 255);
      height[idx] = clamp01(
        alpha * (0.4 + 0.4 * s.detail + 0.2 * valueNoise(u * 30, v * 30, seed + 61)),
      );
    }
  }
  return { diffuse, normal: sobelLeafNormal(height, size, 3.2) };
}

/** RGBA8 bark atlas: dark furrowed bark, or white birch bark with dark horizontal lenticels. */
export function buildBarkPixels(
  birch: boolean,
  size = 128,
): { diffuse: Uint8Array; normal: Uint8Array } {
  const diffuse = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const seed = birch ? 9101 : 8201;
  const tau = Math.PI * 2;
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const idx = py * size + px;
      if (!birch) {
        // Vertically furrowed brown-grey plates wrapping around the trunk (periodic in u).
        const warp =
          Math.sin(u * tau * 2 + v * 3.1) * 0.34 +
          Math.sin(u * tau * 3 - v * 5.3) * 0.18 +
          (fbm(u * 4, v * 2.2, seed, 2) - 0.5) * 0.5;
        const ridges = 0.5 + 0.5 * Math.cos((u * 9 + warp) * tau);
        const grain = fbm(u * 13, v * 4.5, seed + 17, 3);
        const vertical = valueNoise(u * 26, v * 3.1, seed + 29);
        const fissure = smoothstep(0.66, 0.94, 1 - ridges + (grain - 0.5) * 0.25);
        const tone = clamp01(0.22 + 0.56 * ridges + 0.3 * (grain - 0.5) + 0.12 * (vertical - 0.5));
        let r = mix(30, 118, tone);
        let g = mix(23, 98, tone);
        let b = mix(18, 76, tone);
        const light = smoothstep(0.62, 0.95, ridges * 0.6 + grain * 0.4) * 0.35;
        r = mix(r, 142, light);
        g = mix(g, 122, light);
        b = mix(b, 96, light);
        const dark = fissure * 0.78;
        diffuse[idx * 4] = Math.round(mix(r, 20, dark));
        diffuse[idx * 4 + 1] = Math.round(mix(g, 16, dark));
        diffuse[idx * 4 + 2] = Math.round(mix(b, 13, dark));
        diffuse[idx * 4 + 3] = 255;
        height[idx] = clamp01(ridges * 0.78 + grain * 0.22 - fissure * 0.35);
      } else {
        // White birch bark: cream papery base, grey/pink washes and dark horizontal lenticels.
        const wash = fbm(u * 4.5, v * 5.5, seed, 3);
        const fibres = valueNoise(u * 12, v * 46, seed + 11);
        const band = 0.5 + 0.5 * Math.sin(v * tau * 5 + wash * 4);
        let r = mix(206, 240, clamp01(wash * 0.7 + fibres * 0.3));
        let g = mix(198, 234, clamp01(wash * 0.7 + fibres * 0.3));
        let b = mix(184, 224, clamp01(wash * 0.7 + fibres * 0.3));
        const tint = smoothstep(0.58, 0.9, band) * 0.25;
        r = mix(r, 190, tint * 0.35);
        g = mix(g, 172, tint * 0.35);
        b = mix(b, 164, tint * 0.35);
        // Horizontal lenticels: short dark dashes broken along a few row bands.
        let lens = 0;
        const rows = 17;
        const row = Math.floor(v * rows);
        for (let k = -1; k <= 1; k++) {
          const rr = row + k;
          const cy = (rr + 0.5 + (hash2(rr, 11, seed) - 0.5) * 0.55) / rows;
          const dyPx = Math.abs(v - cy) * size;
          const thicknessPx = 1.1 + 2.6 * hash2(rr, 19, seed);
          if (dyPx > thicknessPx * 1.8) continue;
          const cellPos = u * 5 + hash2(rr, 13, seed) * 3;
          const cell = Math.floor(cellPos);
          const frac = cellPos - cell;
          const exists = hash2(cell, rr, seed + 5) > 0.34;
          if (!exists) continue;
          const halfLen = 0.18 + 0.32 * hash2(cell, rr, seed + 9);
          const du = Math.abs(frac - 0.5) / halfLen;
          if (du > 1) continue;
          const horizontal = 1 - smoothstep(0.6, 1, du);
          const vertical = 1 - smoothstep(0.45, 1.1, dyPx / thicknessPx);
          const l = horizontal * vertical;
          if (l > lens) lens = l;
        }
        // A few long dark base cracks like older birch trunks.
        const baseCrack =
          (1 - smoothstep(0.0, 0.16, v)) *
          smoothstep(0.7, 0.95, valueNoise(u * 22, v * 6, seed + 53));
        const dark = clamp01(lens * 0.95 + baseCrack * 0.5);
        diffuse[idx * 4] = Math.round(mix(r, 34, dark));
        diffuse[idx * 4 + 1] = Math.round(mix(g, 29, dark));
        diffuse[idx * 4 + 2] = Math.round(mix(b, 25, dark));
        diffuse[idx * 4 + 3] = 255;
        height[idx] = clamp01(
          0.55 + 0.18 * wash + 0.12 * (fibres - 0.5) - lens * 0.32 - baseCrack * 0.25,
        );
      }
    }
  }
  return { diffuse, normal: sobelLeafNormal(height, size, 2.8) };
}

// ---------------------------------------------------------------------------------------------
// Geometry templates (right-handed CCW winding; Mesh.COUNTERCLOCKWISE convention)
// ---------------------------------------------------------------------------------------------

type V3 = readonly [number, number, number];

interface GeoBuilder {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

interface SpeciesShape {
  height: number;
  radius: number;
  baseY: number;
  profile: (t: number) => number;
}

const SPECIES_SHAPES: Record<TreeSpecies, SpeciesShape> = {
  spruce: {
    height: 13.0,
    radius: 2.9,
    baseY: 1.1,
    profile: t => 0.92 * Math.pow(Math.max(0, 1 - t), 0.88),
  },
  oak: {
    height: 10.2,
    radius: 3.8,
    baseY: 1.9,
    profile: t => Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.52),
  },
  poplar: {
    height: 14.0,
    radius: 1.8,
    baseY: 1.4,
    profile: t => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.86))), 0.68),
  },
  birch: {
    height: 11.0,
    radius: 2.4,
    baseY: 1.6,
    profile: t => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.9))), 0.72),
  },
  linden: {
    height: 11.0,
    radius: 3.5,
    baseY: 1.9,
    profile: t => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.88))), 0.48),
  },
  willow: {
    height: 9.4,
    radius: 4.2,
    baseY: 1.4,
    profile: t => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.82))), 0.38),
  },
};

/** Full species height at scale 1, m (used to scale runtime-extracted trees). */
export const TREE_SPECIES_HEIGHT_M: Record<TreeSpecies, number> = {
  spruce: SPECIES_SHAPES.spruce.height,
  oak: SPECIES_SHAPES.oak.height,
  poplar: SPECIES_SHAPES.poplar.height,
  birch: SPECIES_SHAPES.birch.height,
  linden: SPECIES_SHAPES.linden.height,
  willow: SPECIES_SHAPES.willow.height,
};

function emptyGeo(): GeoBuilder {
  return { positions: [], normals: [], uvs: [], indices: [] };
}

function pushVertex(g: GeoBuilder, p: V3, n: V3, u: number, v: number): number {
  const index = g.positions.length / 3;
  g.positions.push(p[0], p[1], p[2]);
  g.normals.push(n[0], n[1], n[2]);
  g.uvs.push(u, v);
  return index;
}

function pushQuad(
  g: GeoBuilder,
  p0: V3,
  p1: V3,
  p2: V3,
  p3: V3,
  n0: V3,
  n1: V3,
  n2: V3,
  n3: V3,
  uv0: readonly [number, number],
  uv1: readonly [number, number],
  uv2: readonly [number, number],
  uv3: readonly [number, number],
): void {
  const i0 = pushVertex(g, p0, n0, uv0[0], uv0[1]);
  const i1 = pushVertex(g, p1, n1, uv1[0], uv1[1]);
  const i2 = pushVertex(g, p2, n2, uv2[0], uv2[1]);
  const i3 = pushVertex(g, p3, n3, uv3[0], uv3[1]);
  g.indices.push(i0, i1, i2, i0, i2, i3);
}

function toVertexData(g: GeoBuilder): VertexData {
  const data = new VertexData();
  data.positions = g.positions;
  data.normals = g.normals;
  data.uvs = g.uvs;
  data.indices = g.indices;
  return data;
}

const CROWN_ANGLES = [0, Math.PI / 3, (2 * Math.PI) / 3] as const;
const CROWN_SEGMENTS = 7;
const CAP_FRAC = 0.68;
/**
 * The cap samples only a dense leafy patch of the side-view card (no trunk, branches or sky
 * gaps) and is masked to a disc in the shader, so from above it reads as a canopy top.
 */
const CAP_UV_CENTER: readonly [number, number] = [0.5, 0.62];
const CAP_UV_HALF: readonly [number, number] = [0.28, 0.2];
/** Cap disc size relative to the crown width at its height (stays inside the silhouette). */
const CAP_SIZE_FRACTION = 0.78;
/** View elevation (sine) where the cap starts to show / is fully shown: steep views only. */
const CAP_MIN_ELEVATION = 0.68;
const CAP_FULL_ELEVATION = 0.88;

/** Three crossed profiled vertical planes (0/60/120°) + one horizontal upper cap card. */
export function buildCrownVertexData(species: TreeSpecies): VertexData {
  const shape = SPECIES_SHAPES[species];
  const g = emptyGeo();
  for (const angle of CROWN_ANGLES) {
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    // Plane face normal, horizontal and perpendicular to the card: drives edge-on fade.
    const normal: V3 = [-Math.sin(angle), 0, Math.cos(angle)];
    for (let seg = 0; seg < CROWN_SEGMENTS; seg++) {
      const t0 = seg / CROWN_SEGMENTS;
      const t1 = (seg + 1) / CROWN_SEGMENTS;
      const y0 = shape.baseY + shape.height * t0;
      const y1 = shape.baseY + shape.height * t1;
      const w0 = Math.max(0.03, shape.profile(t0)) * shape.radius;
      const w1 = Math.max(0.03, shape.profile(t1)) * shape.radius;
      const l0: V3 = [-dx * w0, y0, -dz * w0];
      const r0: V3 = [dx * w0, y0, dz * w0];
      const r1: V3 = [dx * w1, y1, dz * w1];
      const l1: V3 = [-dx * w1, y1, -dz * w1];
      pushQuad(
        g,
        l0,
        r0,
        r1,
        l1,
        normal,
        normal,
        normal,
        normal,
        [0, t0],
        [1, t0],
        [1, t1],
        [0, t1],
      );
    }
  }
  // Upper cap card: hides the hollow crown from the air and fades edge-on via facing.
  const capY = shape.baseY + shape.height * CAP_FRAC;
  const capHalf = Math.max(
    0.35,
    shape.radius * Math.max(0.05, shape.profile(CAP_FRAC)) * CAP_SIZE_FRACTION,
  );
  const up: V3 = [0, 1, 0];
  pushQuad(
    g,
    [-capHalf, capY, -capHalf],
    [-capHalf, capY, capHalf],
    [capHalf, capY, capHalf],
    [capHalf, capY, -capHalf],
    up,
    up,
    up,
    up,
    [CAP_UV_CENTER[0] - CAP_UV_HALF[0], CAP_UV_CENTER[1] - CAP_UV_HALF[1]],
    [CAP_UV_CENTER[0] - CAP_UV_HALF[0], CAP_UV_CENTER[1] + CAP_UV_HALF[1]],
    [CAP_UV_CENTER[0] + CAP_UV_HALF[0], CAP_UV_CENTER[1] + CAP_UV_HALF[1]],
    [CAP_UV_CENTER[0] + CAP_UV_HALF[0], CAP_UV_CENTER[1] - CAP_UV_HALF[1]],
  );
  return toVertexData(g);
}

const TRUNK_HEIGHT = 4.6;
const TRUNK_SIDES = 6;
const TRUNK_RINGS: readonly (readonly [number, number])[] = [
  [0, 0.27],
  [0.55, 0.21],
  [2.2, 0.15],
  [TRUNK_HEIGHT, 0.085],
];

const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const normalize3 = (a: V3): V3 => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

const BRANCHES: readonly { start: V3; end: V3; r0: number; r1: number }[] = [
  { start: [0.04, 2.45, 0.02], end: [1.28, 4.95, 0.42], r0: 0.105, r1: 0.028 },
  { start: [-0.05, 2.95, -0.03], end: [-1.18, 5.15, -0.62], r0: 0.1, r1: 0.026 },
];

/** Six-sided tapered trunk plus two angled primary branches reaching into the crown. */
export function buildTrunkVertexData(): VertexData {
  const g = emptyGeo();
  const tau = Math.PI * 2;
  for (let ring = 0; ring < TRUNK_RINGS.length - 1; ring++) {
    const [y0, rad0] = TRUNK_RINGS[ring]!;
    const [y1, rad1] = TRUNK_RINGS[ring + 1]!;
    const v0 = y0 / TRUNK_HEIGHT;
    const v1 = y1 / TRUNK_HEIGHT;
    for (let k = 0; k < TRUNK_SIDES; k++) {
      const a0 = (k / TRUNK_SIDES) * tau;
      const a1 = ((k + 1) / TRUNK_SIDES) * tau;
      const n0: V3 = [Math.cos(a0), 0, Math.sin(a0)];
      const n1: V3 = [Math.cos(a1), 0, Math.sin(a1)];
      const p00: V3 = [n0[0] * rad0, y0, n0[2] * rad0];
      const p01: V3 = [n0[0] * rad1, y1, n0[2] * rad1];
      const p11: V3 = [n1[0] * rad1, y1, n1[2] * rad1];
      const p10: V3 = [n1[0] * rad0, y0, n1[2] * rad0];
      const u0 = (k / TRUNK_SIDES) * 2;
      const u1 = ((k + 1) / TRUNK_SIDES) * 2;
      pushQuad(g, p00, p01, p11, p10, n0, n0, n1, n1, [u0, v0], [u0, v1], [u1, v1], [u1, v0]);
    }
  }
  for (const branch of BRANCHES) {
    const axis = normalize3([
      branch.end[0] - branch.start[0],
      branch.end[1] - branch.start[1],
      branch.end[2] - branch.start[2],
    ]);
    const helper: V3 = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const uBasis = normalize3(cross(axis, helper));
    const vBasis = normalize3(cross(uBasis, axis));
    const sides = 5;
    const length = Math.hypot(
      branch.end[0] - branch.start[0],
      branch.end[1] - branch.start[1],
      branch.end[2] - branch.start[2],
    );
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * tau;
      const a1 = ((k + 1) / sides) * tau;
      const n0 = normalize3([
        uBasis[0] * Math.cos(a0) + vBasis[0] * Math.sin(a0),
        uBasis[1] * Math.cos(a0) + vBasis[1] * Math.sin(a0),
        uBasis[2] * Math.cos(a0) + vBasis[2] * Math.sin(a0),
      ]);
      const n1 = normalize3([
        uBasis[0] * Math.cos(a1) + vBasis[0] * Math.sin(a1),
        uBasis[1] * Math.cos(a1) + vBasis[1] * Math.sin(a1),
        uBasis[2] * Math.cos(a1) + vBasis[2] * Math.sin(a1),
      ]);
      const p00: V3 = [
        branch.start[0] + n0[0] * branch.r0,
        branch.start[1] + n0[1] * branch.r0,
        branch.start[2] + n0[2] * branch.r0,
      ];
      const p01: V3 = [
        branch.end[0] + n0[0] * branch.r1,
        branch.end[1] + n0[1] * branch.r1,
        branch.end[2] + n0[2] * branch.r1,
      ];
      const p11: V3 = [
        branch.end[0] + n1[0] * branch.r1,
        branch.end[1] + n1[1] * branch.r1,
        branch.end[2] + n1[2] * branch.r1,
      ];
      const p10: V3 = [
        branch.start[0] + n1[0] * branch.r0,
        branch.start[1] + n1[1] * branch.r0,
        branch.start[2] + n1[2] * branch.r0,
      ];
      const u0 = (k / sides) * 1.5;
      const u1 = ((k + 1) / sides) * 1.5;
      pushQuad(
        g,
        p00,
        p01,
        p11,
        p10,
        n0,
        n0,
        n1,
        n1,
        [u0, 0],
        [u0, length * 0.55],
        [u1, length * 0.55],
        [u1, 0],
      );
    }
  }
  return toVertexData(g);
}

// ---------------------------------------------------------------------------------------------
// Volumetric foliage PBR plugin
// ---------------------------------------------------------------------------------------------

export interface TreeRenderState {
  time: number;
  sunDir: [number, number, number];
  sunIntensity: number;
}

export interface VolumetricFoliageOptions {
  volumeNormal?: BaseTexture;
  leafNormal?: BaseTexture;
  state?: TreeRenderState;
}

const TREE_WIND_GLSL = /* glsl */ `
#ifdef ${TREE_FOLIAGE_DEFINE}
{
  float bellTreeH = max(positionUpdated.y, 0.0);
  float bellTreePhase = finalWorld[3].x * 0.07 + finalWorld[3].z * 0.05;
  // Gusts cross the town slowly; between them the crowns barely move.
  float bellTreeGust = 0.75 + 0.55 * sin(bellTreeTime.x * 0.31 - bellTreePhase * 0.35);
  float bellTreeSway = bellTreeGust * (sin(bellTreeTime.x * 1.35 + bellTreePhase) * 0.011
                     + sin(bellTreeTime.x * 2.85 + bellTreePhase * 1.6 + positionUpdated.y * 0.35) * 0.004);
  worldPos.x += bellTreeSway * bellTreeH;
  worldPos.z += bellTreeSway * 0.45 * bellTreeH;
  vPositionW = vec3(worldPos);
}
#endif
`;

const TREE_FRAGMENT_DEFS = /* glsl */ `
#ifdef ${TREE_FOLIAGE_DEFINE}
uniform sampler2D bellVolNormalTex;
uniform sampler2D bellLeafNormalTex;
#endif
`;

const TREE_ALPHA_GLSL = /* glsl */ `
#ifdef ${TREE_FOLIAGE_DEFINE}
{
  float facing = abs(dot(normalize(vNormalW), normalize(vEyePosition.xyz - vPositionW)));
  float crownFoot = clamp(vAlbedoUV.y, 0.0, 1.0);
  float bellRimFade = smoothstep(0.03, 0.20, crownFoot)
                    * (1.0 - smoothstep(0.78, 0.9, crownFoot));
  // Mip-compensated coverage: trilinear mips average leaf alpha with the empty card margin, so
  // distant crowns fall under the cutoff and collapse to thin trunk-like spikes. Scale alpha
  // by the sampled mip level (Golus-style) to keep the crown silhouette area at any distance.
  vec2 bellUvPx = vAlbedoUV * ${TREE_ATLAS_SIZE_PX.toFixed(1)};
  vec2 bellDx = dFdx(bellUvPx);
  vec2 bellDy = dFdy(bellUvPx);
  float bellLod = max(0.0, 0.5 * log2(max(dot(bellDx, bellDx), dot(bellDy, bellDy))));
  alpha *= 1.0 + max(bellLod - ${TREE_MIP_ALPHA_START.toFixed(2)}, 0.0) * ${TREE_MIP_ALPHA_GAIN.toFixed(3)};
  // The horizontal cap card only helps from above; edge-on or from below it reads as a pale
  // disc/fan, so it fades by the signed view elevation.
  float bellCapFade = 1.0;
  if (abs(vNormalW.y) > 0.9) {
    vec2 bellCapQ = (vAlbedoUV - vec2(${CAP_UV_CENTER[0].toFixed(2)}, ${CAP_UV_CENTER[1].toFixed(2)}))
                  / vec2(${CAP_UV_HALF[0].toFixed(2)}, ${CAP_UV_HALF[1].toFixed(2)});
    bellCapFade = smoothstep(${CAP_MIN_ELEVATION.toFixed(2)}, ${CAP_FULL_ELEVATION.toFixed(2)}, normalize(vEyePosition.xyz - vPositionW).y)
                * (1.0 - smoothstep(0.6, 1.0, length(bellCapQ)));
    bellRimFade = 1.0;
  }
  // Three cards 60 deg apart: one always faces the eye at >= cos(30 deg), so edge-on slivers can go.
  alpha *= smoothstep(0.2, 0.5, facing) * bellRimFade * bellCapFade;
  if (alpha < ALPHATESTVALUE) discard;
  // PBR already resolved the cutout before this hook. After our extra edge test,
  // surviving leaves must be opaque or the page background shows through the canvas.
  #ifndef ALPHABLEND
    alpha = 1.0;
  #endif
}
#endif
`;

const TREE_NORMAL_GLSL = /* glsl */ `
#ifdef ${TREE_FOLIAGE_DEFINE}
{
  vec3 bellCardN = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 bellCardT = vec3(-bellCardN.z, 0.0, bellCardN.x);
  float bellCardTLen = length(bellCardT);
  bellCardT = bellCardTLen > 0.001 ? bellCardT / bellCardTLen : vec3(1.0, 0.0, 0.0);
  vec3 bellVolN = texture2D(bellVolNormalTex, vAlbedoUV).xyz * 2.0 - 1.0;
  vec3 bellLeafN = texture2D(bellLeafNormalTex, vAlbedoUV).xyz * 2.0 - 1.0;
  vec3 bellDomeN = normalize(bellCardT * bellVolN.x + vec3(0.0, 1.0, 0.0) * bellVolN.y
                             + bellCardN * max(bellVolN.z, 0.05));
  vec3 bellLeafW = normalize(bellCardT * bellLeafN.x + vec3(0.0, 1.0, 0.0) * bellLeafN.y
                             + bellCardN * max(bellLeafN.z, 0.2));
  normalW = normalize(bellDomeN * 0.62 + bellLeafW * 0.28 + vec3(0.0, 0.22, 0.0));
}
#endif
`;

const TREE_SSS_GLSL = /* glsl */ `
#ifdef ${TREE_FOLIAGE_DEFINE}
{
  // The sky reaches the top of a crown and hardly its inside: lighter, warmer tops over cool feet.
  float bellCrownTop = abs(vNormalW.y) > 0.9 ? 1.0 : smoothstep(0.12, 0.80, vAlbedoUV.y);
  finalColor.rgb *= mix(vec3(0.62, 0.70, 0.74), vec3(1.26, 1.20, 1.00), bellCrownTop);
  finalColor.rgb += vec3(0.92, 1.0, 0.42) * (0.55 + 0.45 * bellCrownTop)
    * (0.12 + 0.40 * pow(max(dot(normalize(vPositionW - vEyePosition.xyz), bellTreeSun.xyz), 0.0), 4.0))
    * bellTreeSun.w * surfaceAlbedo;
}
#endif
`;

const DEFAULT_TREE_STATE: TreeRenderState = {
  time: 0,
  sunDir: [0.42, 0.84, 0.34],
  sunIntensity: 0.4,
};

export class VolumetricFoliagePlugin extends MaterialPluginBase {
  private _volumeNormal: BaseTexture | null;
  private _leafNormal: BaseTexture | null;
  private readonly _state: TreeRenderState;

  constructor(material: Material, options: VolumetricFoliageOptions = {}) {
    super(material, TREE_FOLIAGE_PLUGIN_NAME, 235, { [TREE_FOLIAGE_DEFINE]: false });
    this.registerForExtraEvents = true;
    this._volumeNormal = options.volumeNormal ?? null;
    this._leafNormal = options.leafNormal ?? null;
    this._state = options.state ?? DEFAULT_TREE_STATE;
    this._enable(true);
  }

  setVolumeNormal(texture: BaseTexture | null): void {
    this._volumeNormal = texture;
  }

  setLeafNormal(texture: BaseTexture | null): void {
    this._leafNormal = texture;
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[TREE_FOLIAGE_DEFINE] = true;
  }

  override getClassName(): string {
    return 'VolumetricFoliagePlugin';
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('bellVolNormalTex', 'bellLeafNormalTex');
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'bellTreeTime', size: 4, type: 'vec4' },
        { name: 'bellTreeSun', size: 4, type: 'vec4' },
      ],
      vertex: 'uniform vec4 bellTreeTime;\nuniform vec4 bellTreeSun;',
      fragment: 'uniform vec4 bellTreeTime;\nuniform vec4 bellTreeSun;',
    };
  }

  override bindForSubMesh(ubo: UniformBuffer, scene: Scene): void {
    this.bindTreeUniforms(ubo, scene);
  }

  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    _subMesh: SubMesh,
  ): void {
    this.bindTreeUniforms(ubo, scene);
  }

  private bindTreeUniforms(ubo: UniformBuffer, _scene: Scene): void {
    if (this._volumeNormal) ubo.setTexture('bellVolNormalTex', this._volumeNormal);
    if (this._leafNormal) ubo.setTexture('bellLeafNormalTex', this._leafNormal);
    const state = this._state;
    ubo.updateFloat4('bellTreeTime', state.time, 0, 0, 0);
    ubo.updateFloat4(
      'bellTreeSun',
      state.sunDir[0],
      state.sunDir[1],
      state.sunDir[2],
      state.sunIntensity,
    );
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex') {
      return { CUSTOM_VERTEX_UPDATE_WORLDPOS: TREE_WIND_GLSL };
    }
    if (shaderType === 'fragment') {
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: TREE_FRAGMENT_DEFS,
        CUSTOM_FRAGMENT_UPDATE_ALPHA: TREE_ALPHA_GLSL,
        CUSTOM_FRAGMENT_BEFORE_LIGHTS: TREE_NORMAL_GLSL,
        CUSTOM_FRAGMENT_BEFORE_FOG: TREE_SSS_GLSL,
      };
    }
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// City tree system: spatial cells × species, ThinInstance sectors
// ---------------------------------------------------------------------------------------------

export interface CityTreeSystem {
  setQuality(q: Quality): void;
  /** Camera ground position for sector distance culling: `(x, z)` or a `{ x, z }` point. */
  setCameraPos(x: number | { x: number; z: number }, z?: number): void;
  /** Appends runtime-extracted legacy trees (e.g. live packages without trees.json). */
  addTrees(rows: TreesManifest['trees']): void | (() => void);
  shadowCasters(): readonly AbstractMesh[];
  /** Trees held by the system (built or not). */
  treeCount(): number;
  /** Rows of the trees inside an xz box (for planners that must keep their distance). */
  rowsInBox(minX: number, minZ: number, maxX: number, maxZ: number): TreesManifest['trees'];
  /** Per-frame pump: builds pending in-range sectors (lazy systems) within a small budget. */
  update(): void;
  /** One hidden single-instance crown+trunk mesh per species, for shader warm-up; caller disposes. */
  warmMeshes(): Mesh[];
  dispose(): void;
}

interface TreeEntry {
  x: number;
  baseY: number;
  z: number;
  scale: number;
  yaw: number;
  species: TreeSpecies;
}

interface SectorGroup {
  key: string;
  species: TreeSpecies;
  cellX: number;
  cellZ: number;
  trees: TreeEntry[];
  /** xz bounds of the group's trees, m (nearest-point ring culling). */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Warm-up meshes sit this far below the world origin, m (never visible). */
const WARM_MESH_DEPTH_M = -10000;
/** Lazy sectors built per visibility pass while moving (each build is a few hundred µs at most). */
const LAZY_BUILDS_PER_PASS = 3;
/** Lazy sectors further than range × this are disposed (hysteresis against rebuild churn). */
const LAZY_DISPOSE_RANGE_FACTOR = 1.6;

function isTreeSpecies(value: unknown): value is TreeSpecies {
  return typeof value === 'string' && (TREE_SPECIES as readonly string[]).includes(value);
}

function writeTreeMatrix(target: Float32Array, slot: number, tree: TreeEntry): void {
  const s = tree.scale;
  const cos = Math.cos(tree.yaw);
  const sin = Math.sin(tree.yaw);
  const offset = slot * 16;
  target[offset] = cos * s;
  target[offset + 1] = 0;
  target[offset + 2] = -sin * s;
  target[offset + 3] = 0;
  target[offset + 4] = 0;
  target[offset + 5] = s;
  target[offset + 6] = 0;
  target[offset + 7] = 0;
  target[offset + 8] = sin * s;
  target[offset + 9] = 0;
  target[offset + 10] = cos * s;
  target[offset + 11] = 0;
  target[offset + 12] = tree.x;
  target[offset + 13] = tree.baseY;
  target[offset + 14] = tree.z;
  target[offset + 15] = 1;
}

function treeColorJitter(tree: TreeEntry, index: number): readonly [number, number, number] {
  const h1 = hash2(Math.round(tree.x * 7), Math.round(tree.z * 7), 101 + index);
  const h2 = hash2(Math.round(tree.x * 11), Math.round(tree.z * 11), 211 + index);
  const h3 = hash2(Math.round(tree.x * 13), Math.round(tree.z * 13), 307 + index);
  const brightness = 0.93 + 0.13 * h1; // subtle ±7% brightness
  const warm = 0.94 + 0.12 * h2; // subtle ±6% hue shift
  return [
    clamp(brightness * warm, 0.88, 1.1),
    clamp(brightness * 1.01, 0.88, 1.1),
    clamp(brightness * (1.02 - 0.1 * h3), 0.88, 1.1),
  ];
}

function makeRawTexture(
  scene: Scene,
  pixels: Uint8Array,
  size: number,
  name: string,
  wrap: boolean,
  hasAlpha: boolean,
): RawTexture {
  const texture = new RawTexture(
    pixels,
    size,
    size,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    true,
    false,
    Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
  );
  texture.name = name;
  const address = wrap ? Constants.TEXTURE_WRAP_ADDRESSMODE : Constants.TEXTURE_CLAMP_ADDRESSMODE;
  texture.wrapU = address;
  texture.wrapV = address;
  texture.anisotropicFilteringLevel = 4;
  texture.hasAlpha = hasAlpha;
  return texture;
}

export interface CityTreeOptions {
  /** Spatial cell size for thin-instance sectors, m (default SECTOR_M = 512). */
  sectorM?: number;
  /** Optional per-quality active distance overrides, m. */
  activeDistanceM?: Partial<Record<Quality, number>>;
  /**
   * Build sector meshes only when they come into range (and dispose far ones), so a region-wide
   * manifest does not keep thousands of disabled meshes in the scene. Default false (eager).
   */
  lazy?: boolean;
}

export function createCityTreeSystem(
  scene: Scene,
  manifest: TreesManifest,
  options: CityTreeOptions = {},
): CityTreeSystem {
  const sectorM = options.sectorM ?? SECTOR_M;
  const groups = new Map<string, SectorGroup>();
  const declaredSpecies = Array.isArray(manifest.species) ? manifest.species : [];
  type PreviousSector = Pick<SectorGroup, 'minX' | 'maxX' | 'minZ' | 'maxZ'> & {
    count: number;
    built: boolean;
  };
  /** Bumped whenever the tree set changes, so the near sprigs are re-selected. */
  let revision = 0;
  const addRows = (rows: TreesManifest['trees'], previous?: Map<string, PreviousSector>): void => {
    const treeRows = Array.isArray(rows) ? rows : [];
    for (const row of treeRows) {
      if (!Array.isArray(row) || row.length < 6) continue;
      const [x, baseY, z, scale, speciesIdx, yaw] = row;
      if (
        !Number.isFinite(x) ||
        !Number.isFinite(baseY) ||
        !Number.isFinite(z) ||
        !Number.isFinite(scale) ||
        !Number.isFinite(speciesIdx) ||
        !Number.isFinite(yaw)
      ) {
        continue;
      }
      const declared = declaredSpecies[speciesIdx];
      const species =
        typeof declared === 'string'
          ? isTreeSpecies(declared.toLowerCase())
            ? (declared.toLowerCase() as TreeSpecies)
            : null
          : (TREE_SPECIES[speciesIdx] ?? null);
      if (!species) continue;
      const cx = Math.floor(x / sectorM);
      const cz = Math.floor(z / sectorM);
      const key = `${species}:${cx}:${cz}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          key,
          species,
          cellX: cx,
          cellZ: cz,
          trees: [],
          minX: x,
          maxX: x,
          minZ: z,
          maxZ: z,
        };
        groups.set(key, group);
      }
      if (previous && !previous.has(key)) {
        const { minX, maxX, minZ, maxZ } = group;
        previous.set(key, {
          minX,
          maxX,
          minZ,
          maxZ,
          count: group.trees.length,
          built: groupMeshes.has(key),
        });
      }
      group.trees.push({ x, baseY, z, scale, yaw, species });
      revision++;
      if (x < group.minX) group.minX = x;
      if (x > group.maxX) group.maxX = x;
      if (z < group.minZ) group.minZ = z;
      if (z > group.maxZ) group.maxZ = z;
    }
  };

  const textures: BaseTexture[] = [];
  const materials: Material[] = [];
  const plugins: VolumetricFoliagePlugin[] = [];
  const meshes: Mesh[] = [];
  const groupMeshes = new Map<string, Mesh[]>();
  addRows(manifest.trees);
  const lazy = options.lazy ?? false;
  /** Sorted group keys (stable build order). */
  let groupKeys: string[] = [];
  let pendingBuilds = 0;
  const range: TreeRangeState = { rangeM: TREE_ACTIVE_DISTANCE_M.high };
  const foliageMaterials = new Map<TreeSpecies, PBRMaterial>();
  const barkMaterials = new Map<BarkMaterialKind, PBRMaterial>();
  const barkFallbacks = new Map<'birch' | 'dark', { diffuse: RawTexture; normal: RawTexture }>();
  const barkWatchReleases: (() => void)[] = [];
  const sprigs = createTreeSprigs(scene, {
    branches: BRANCHES,
    species: TREE_SPECIES,
    range,
    rowsInBox: (minX, minZ, maxX, maxZ) => system.rowsInBox(minX, minZ, maxX, maxZ),
    writeMatrix: (target, slot, [x, baseY, z, scale, speciesIdx, yaw]) =>
      writeTreeMatrix(target, slot, {
        x,
        baseY,
        z,
        scale,
        yaw,
        species: TREE_SPECIES[speciesIdx]!,
      }),
  });
  const crownGeometry = new Map<TreeSpecies, VertexData>();
  const trunkGeometry = buildTrunkVertexData();
  let volumeNormalTex: RawTexture | null = null;
  let disposed = false;
  let currentQuality: Quality = 'high';
  let cameraX = 0;
  let cameraZ = 0;

  const loadBrowserTexture = (
    url: string,
    options: { name: string; wrap: boolean; hasAlpha: boolean; gammaSpace: boolean },
    onLoaded: (texture: Texture) => void,
  ): void => {
    // Babylon's default invertY=true maps v=0 to the image bottom row; crown UVs run v=0
    // at the crown base and v=1 at the top, so Streets GL's upright PNG cards load right-side up.
    const texture = new Texture(url, scene, false, true, Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
    texture.name = options.name;
    const address = options.wrap
      ? Constants.TEXTURE_WRAP_ADDRESSMODE
      : Constants.TEXTURE_CLAMP_ADDRESSMODE;
    texture.wrapU = address;
    texture.wrapV = address;
    texture.anisotropicFilteringLevel = 4;
    texture.hasAlpha = options.hasAlpha;
    texture.gammaSpace = options.gammaSpace;
    textures.push(texture);
    texture.onLoadObservable.addOnce(() => {
      if (disposed) return;
      onLoaded(texture);
    });
  };

  const state: TreeRenderState = {
    time: 0,
    sunDir: [
      DEFAULT_TREE_STATE.sunDir[0],
      DEFAULT_TREE_STATE.sunDir[1],
      DEFAULT_TREE_STATE.sunDir[2],
    ],
    sunIntensity: DEFAULT_TREE_STATE.sunIntensity,
  };
  const syncState = (): void => {
    state.time = performance.now() / 1000;
    const sun = scene.lights.find(light => light.name === 'sun') as DirectionalLight | undefined;
    if (!sun) return;
    const d = sun.direction;
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    state.sunDir = [-d.x / len, -d.y / len, -d.z / len];
    state.sunIntensity = clamp(sun.intensity / CITY_FULL_SUN, 0, 1);
  };
  syncState();
  const observer = scene.onBeforeRenderObservable.add(syncState);

  const volumeNormalTexture = (): RawTexture => {
    if (volumeNormalTex) return volumeNormalTex;
    volumeNormalTex = makeRawTexture(
      scene,
      buildVolumeNormalPixels(),
      128,
      'tree_volume_normal',
      false,
      false,
    );
    textures.push(volumeNormalTex);
    return volumeNormalTex;
  };

  const foliageMaterialFor = (species: TreeSpecies): PBRMaterial => {
    const known = foliageMaterials.get(species);
    if (known) return known;
    const atlas = buildFoliageAtlasPixels(species, 256);
    const diffuse = makeRawTexture(
      scene,
      atlas.diffuse,
      256,
      `tree_foliage_${species}_diffuse`,
      false,
      true,
    );
    const normal = makeRawTexture(
      scene,
      atlas.normal,
      256,
      `tree_foliage_${species}_normal`,
      false,
      false,
    );
    textures.push(diffuse, normal);
    const material = new PBRMaterial(`tree_foliage_${species}`, scene);
    (material as { metadata?: unknown }).metadata = { volumetricTree: true };
    material.albedoColor = Color3.White();
    material.albedoTexture = diffuse;
    material.useAlphaFromAlbedoTexture = true;
    material.transparencyMode = Material.MATERIAL_ALPHATEST;
    material.alphaCutOff = TREE_ALPHA_CUTOFF;
    material.backFaceCulling = false;
    material.twoSidedLighting = true;
    material.roughness = 0.88;
    material.metallic = 0;
    material.metallicF0Factor = TREE_FOLIAGE_F0_FACTOR;
    (material as unknown as { alphaToCoverage?: boolean }).alphaToCoverage = true;
    new TreeFogPlugin(material, range);
    const plugin = new VolumetricFoliagePlugin(material, {
      volumeNormal: volumeNormalTexture(),
      leafNormal: normal,
      state,
    });
    plugins.push(plugin);
    materials.push(material);
    foliageMaterials.set(species, material);
    if (canLoadBrowserAssets(scene)) {
      const asset = TREE_FOLIAGE_ASSET[species];
      loadBrowserTexture(
        `${TREE_PBR_ASSET_ROOT}${asset}_diffuse.webp`,
        {
          name: `tree_foliage_${species}_diffuse_asset`,
          wrap: false,
          hasAlpha: true,
          gammaSpace: true,
        },
        texture => {
          material.albedoTexture = texture;
          material.useAlphaFromAlbedoTexture = true;
        },
      );
      loadBrowserTexture(
        `${TREE_PBR_ASSET_ROOT}${asset}_normal.webp`,
        {
          name: `tree_foliage_${species}_normal_asset`,
          wrap: false,
          hasAlpha: false,
          gammaSpace: false,
        },
        texture => {
          plugin.setLeafNormal(texture);
        },
      );
    }
    return material;
  };

  const barkFallbackFor = (birch: boolean): { diffuse: RawTexture; normal: RawTexture } => {
    const kind = birch ? 'birch' : 'dark';
    const known = barkFallbacks.get(kind);
    if (known) return known;
    const atlas = buildBarkPixels(birch, 128);
    const diffuse = makeRawTexture(
      scene,
      atlas.diffuse,
      128,
      `tree_bark_${kind}_diffuse`,
      true,
      false,
    );
    const normal = makeRawTexture(
      scene,
      atlas.normal,
      128,
      `tree_bark_${kind}_normal`,
      true,
      false,
    );
    textures.push(diffuse, normal);
    const fallback = { diffuse, normal };
    barkFallbacks.set(kind, fallback);
    return fallback;
  };

  const barkMaterialFor = (kind: BarkMaterialKind): PBRMaterial => {
    const artKey = BARK_ART_KEY[kind];
    const art = artKey ? cityArt(scene) : undefined;
    const metres = artKey && art?.catalog.textures[artKey]?.metres;
    if (artKey && !metres) return barkMaterialFor('dark');
    const known = barkMaterials.get(kind);
    if (known) return known;
    const fallback = barkFallbackFor(kind === 'birch');
    const material = new PBRMaterial(`tree_bark_${kind}`, scene);
    (material as { metadata?: unknown }).metadata = { volumetricTree: true };
    material.albedoColor = Color3.White();
    material.albedoTexture = fallback.diffuse;
    material.bumpTexture = fallback.normal;
    material.roughness = 0.95;
    material.metallic = 0;
    material.backFaceCulling = false;
    material.twoSidedLighting = true;
    (material as unknown as { alphaToCoverage?: boolean }).alphaToCoverage = true;
    new TreeFogPlugin(material, range);
    materials.push(material);
    barkMaterials.set(kind, material);
    if (kind === 'dark' && canLoadBrowserAssets(scene)) {
      loadBrowserTexture(
        `${TREE_PBR_ASSET_ROOT}bark_willow_diff.webp`,
        {
          name: 'tree_bark_dark_diffuse_asset',
          wrap: true,
          hasAlpha: false,
          gammaSpace: true,
        },
        texture => {
          material.albedoTexture = texture;
        },
      );
      loadBrowserTexture(
        `${TREE_PBR_ASSET_ROOT}bark_willow_nor.webp`,
        {
          name: 'tree_bark_dark_normal_asset',
          wrap: true,
          hasAlpha: false,
          gammaSpace: false,
        },
        texture => {
          material.bumpTexture = texture;
        },
      );
    }
    if (art && artKey && metres) {
      const release = art.watch(artKey, texture => {
        if (disposed) return;
        // These two albedos are exclusive to PBR trunks. Wrap whole repeats around
        // the nominal trunk and orient the top-down image along the rising V axis.
        texture.gammaSpace = true;
        texture.uScale = Math.max(1, Math.round((2 * Math.PI * 0.18) / metres)) / 2;
        texture.vScale = -TRUNK_HEIGHT / metres;
        material.albedoTexture = texture;
      });
      barkWatchReleases.push(release);
    }
    return material;
  };

  const buildGroup = (group: SectorGroup): void => {
    const count = group.trees.length;
    if (count === 0) return;
    const matrices = new Float32Array(count * 16);
    const colors = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const tree = group.trees[i]!;
      writeTreeMatrix(matrices, i, tree);
      const color = treeColorJitter(tree, i);
      colors[i * 4] = color[0];
      colors[i * 4 + 1] = color[1];
      colors[i * 4 + 2] = color[2];
      colors[i * 4 + 3] = 1;
    }
    const foliage = foliageMaterialFor(group.species);
    const bark = barkMaterialFor(BARK_MATERIAL_KIND[group.species]);
    let crownData = crownGeometry.get(group.species);
    if (!crownData) {
      crownData = buildCrownVertexData(group.species);
      crownGeometry.set(group.species, crownData);
    }
    const suffix = `${group.species}/${group.cellX}_${group.cellZ}`;
    const created: Mesh[] = [];
    groupMeshes.set(group.key, created);
    for (const part of ['crown', 'trunk'] as const) {
      const mesh = new Mesh(`volumetric-trees/${part}/${suffix}`, scene);
      meshes.push(mesh);
      created.push(mesh);
      (part === 'crown' ? crownData : trunkGeometry).applyToMesh(mesh);
      mesh.material = part === 'crown' ? foliage : bark;
      mesh.isPickable = false;
      mesh.thinInstanceEnablePicking = false;
      mesh.receiveShadows = true;
      mesh.metadata = { volumetricTree: true };
      mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
      mesh.thinInstanceSetBuffer('color', colors, 4, true);
      mesh.freezeWorldMatrix();
    }
  };

  const disposeGroups = (keys: Iterable<string>): void => {
    const stale = new Set<Mesh>();
    for (const key of keys) {
      const old = groupMeshes.get(key);
      if (!old) continue;
      for (const mesh of old) stale.add(mesh);
      groupMeshes.delete(key);
    }
    if (stale.size === 0) return;
    for (let i = meshes.length - 1; i >= 0; i--) {
      const mesh = meshes[i]!;
      if (!stale.has(mesh)) continue;
      meshes.splice(i, 1);
      mesh.dispose(false, false);
    }
  };

  groupKeys = [...groups.keys()].sort();
  if (!lazy) for (const key of groupKeys) buildGroup(groups.get(key)!);

  if (canLoadBrowserAssets(scene)) {
    loadBrowserTexture(
      `${TREE_PBR_ASSET_ROOT}tree_volume_normal.webp`,
      {
        name: 'tree_volume_normal_asset',
        wrap: false,
        hasAlpha: false,
        gammaSpace: false,
      },
      texture => {
        for (const plugin of plugins) plugin.setVolumeNormal(texture);
      },
    );
  }

  const applyVisibility = (buildBudget: number, newlyBuilt?: string[]): void => {
    if (disposed) return;
    const limit =
      options.activeDistanceM?.[currentQuality] ?? TREE_ACTIVE_DISTANCE_M[currentQuality];
    range.rangeM = limit;
    let budget = buildBudget;
    let pending = 0;
    const far: string[] = [];
    for (const key of groupKeys) {
      const group = groups.get(key)!;
      // Nearest point of the sector's tree bounds: a sector the camera stands in is always on,
      // whatever its size; the vertex shader then cuts single trees at the same range.
      const dx = Math.max(group.minX - cameraX, 0, cameraX - group.maxX);
      const dz = Math.max(group.minZ - cameraZ, 0, cameraZ - group.maxZ);
      const distance = Math.hypot(dx, dz);
      const visible = distance <= limit;
      let built = groupMeshes.get(key);
      if (!built && visible && lazy) {
        if (budget > 0) {
          budget--;
          newlyBuilt?.push(key);
          buildGroup(group);
          built = groupMeshes.get(key);
        } else {
          pending++;
        }
      }
      if (!built) continue;
      if (lazy && distance > limit * LAZY_DISPOSE_RANGE_FACTOR) {
        far.push(key);
        continue;
      }
      for (const mesh of built) if (mesh.isEnabled() !== visible) mesh.setEnabled(visible);
    }
    if (far.length > 0) disposeGroups(far);
    pendingBuilds = pending;
    sprigs.update(cameraX, cameraZ, currentQuality, revision);
  };

  const system: CityTreeSystem = {
    setQuality(q: Quality): void {
      currentQuality = q;
      applyVisibility(Number.POSITIVE_INFINITY);
    },
    setCameraPos(x: number | { x: number; z: number }, z?: number): void {
      if (typeof x === 'number') {
        cameraX = x;
        cameraZ = z ?? 0;
      } else {
        cameraX = x.x;
        cameraZ = x.z;
      }
      applyVisibility(LAZY_BUILDS_PER_PASS);
    },
    addTrees(rows) {
      if (disposed) return;
      const previous = new Map<string, PreviousSector>();
      // A visibility pass may also consume pending lazy builds in unrelated sectors.
      const newlyBuilt: string[] = [];
      const undo = () => {
        if (disposed || !previous.size) return;
        disposeGroups(newlyBuilt);
        disposeGroups(previous.keys());
        const rebuild: string[] = [];
        for (const [key, { count, built, ...bounds }] of previous) {
          if (!count) {
            groups.delete(key);
            continue;
          }
          const group = groups.get(key)!;
          group.trees.length = count;
          Object.assign(group, bounds);
          if (built) rebuild.push(key);
        }
        previous.clear();
        revision++;
        groupKeys = [...groups.keys()].sort();
        for (const key of rebuild.sort()) buildGroup(groups.get(key)!);
        applyVisibility(0);
      };
      try {
        addRows(rows, previous);
        if (!previous.size) return;
        disposeGroups(previous.keys());
        groupKeys = [...groups.keys()].sort();
        if (!lazy) for (const key of [...previous.keys()].sort()) buildGroup(groups.get(key)!);
        applyVisibility(LAZY_BUILDS_PER_PASS, newlyBuilt);
        return undo;
      } catch (error) {
        undo();
        throw error;
      }
    },
    shadowCasters(): readonly AbstractMesh[] {
      return meshes;
    },
    rowsInBox(minX, minZ, maxX, maxZ) {
      const rows: TreesManifest['trees'][number][] = [];
      for (const group of groups.values()) {
        if (group.maxX < minX || group.minX > maxX || group.maxZ < minZ || group.minZ > maxZ) {
          continue;
        }
        const speciesIdx = TREE_SPECIES.indexOf(group.species);
        for (const t of group.trees) {
          if (t.x < minX || t.x > maxX || t.z < minZ || t.z > maxZ) continue;
          rows.push([t.x, t.baseY, t.z, t.scale, speciesIdx, t.yaw]);
        }
      }
      return rows;
    },
    treeCount(): number {
      let total = 0;
      for (const group of groups.values()) total += group.trees.length;
      return total;
    },
    update(): void {
      if (pendingBuilds > 0) applyVisibility(LAZY_BUILDS_PER_PASS);
    },
    warmMeshes(): Mesh[] {
      const warm: Mesh[] = [];
      const matrix = new Float32Array(16);
      // One instance far below the world: compiled with the same thin-instance defines.
      writeTreeMatrix(matrix, 0, {
        x: 0,
        baseY: WARM_MESH_DEPTH_M,
        z: 0,
        scale: 1,
        yaw: 0,
        species: 'oak',
      });
      const color = new Float32Array([1, 1, 1, 1]);
      for (const species of TREE_SPECIES) {
        let crownData = crownGeometry.get(species);
        if (!crownData) {
          crownData = buildCrownVertexData(species);
          crownGeometry.set(species, crownData);
        }
        for (const part of ['crown', 'trunk'] as const) {
          const mesh = new Mesh(`volumetric-trees/warm/${part}/${species}`, scene);
          (part === 'crown' ? crownData : trunkGeometry).applyToMesh(mesh);
          mesh.material =
            part === 'crown'
              ? foliageMaterialFor(species)
              : barkMaterialFor(BARK_MATERIAL_KIND[species]);
          mesh.isPickable = false;
          mesh.receiveShadows = true;
          mesh.metadata = { volumetricTree: true };
          mesh.thinInstanceSetBuffer('matrix', matrix.slice(), 16, true);
          mesh.thinInstanceSetBuffer('color', color.slice(), 4, true);
          warm.push(mesh);
        }
      }
      warm.push(...sprigs.warmMeshes());
      return warm;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const release of barkWatchReleases) release();
      barkWatchReleases.length = 0;
      sprigs.dispose();
      scene.onBeforeRenderObservable.remove(observer);
      for (const mesh of meshes) mesh.dispose(false, false);
      for (const material of materials) material.dispose(true, false);
      for (const texture of textures) texture.dispose();
      meshes.length = 0;
      materials.length = 0;
      textures.length = 0;
      groupMeshes.clear();
      groupKeys = [];
      foliageMaterials.clear();
      barkMaterials.clear();
      barkFallbacks.clear();
      plugins.length = 0;
      crownGeometry.clear();
      volumeNormalTex = null;
    },
  };
  return system;
}

function isTreesManifest(value: unknown): value is TreesManifest {
  if (typeof value !== 'object' || value === null) return false;
  const raw = value as Partial<TreesManifest>;
  return (
    raw.format === 'bell-trees' &&
    raw.version === 1 &&
    Array.isArray(raw.species) &&
    Array.isArray(raw.trees)
  );
}

/** Loads a `bell-trees` manifest; a 404, network or parse failure resolves null cleanly. */
export async function loadCityTrees(
  scene: Scene,
  url: string,
  options?: CityTreeOptions,
): Promise<CityTreeSystem | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const raw: unknown = await response.json();
    if (!isTreesManifest(raw)) return null;
    return createCityTreeSystem(scene, raw, options);
  } catch {
    return null;
  }
}

const LEGACY_TREE_NAME = /tree_canopy|tree_trunk|tree_birch|foliage_tree|region_tree/i;

/** True for old exported tree material/mesh names, including merged outdoor batches. */
export function isLegacyGlbTreeMesh(mesh: {
  name?: string | null;
  material?: { name?: string | null } | null;
}): boolean {
  return LEGACY_TREE_NAME.test(mesh.name ?? '') || LEGACY_TREE_NAME.test(mesh.material?.name ?? '');
}
