// Procedural ground PBR layers and the tile surface mask for the city ground.
//
// The five layers are deterministic, seamlessly tileable RGBA8 fields:
//   R  tangent-space normal X (128 = flat), from a periodic Sobel height gradient
//   G  tangent-space normal Y (128 = flat)
//   B  PBR roughness (linear 0..1)
//   A  micro-height / detail cavity
// No DOM or canvas is used, so the bytes are identical in Bun tests and the browser.
import { Constants } from '@babylonjs/core/Engines/constants';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { RawTexture2DArray } from '@babylonjs/core/Materials/Textures/rawTexture2DArray';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';

export const GROUND_PBR_LAYERS = ['asphalt', 'paving', 'dirt', 'grass', 'sand'] as const;
export type GroundPbrLayer = (typeof GROUND_PBR_LAYERS)[number];
export const GROUND_PBR_SIZE = 256;
const GROUND_PBR_ASSET_ROOT = '/assets/zp-pbr/ground/';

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

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v: number): number => clamp(v, 0, 1);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);
const smoothstep = (edge0: number, edge1: number, x: number): number =>
  smooth(clamp01((x - edge0) / (edge1 - edge0)));

/** Integer lattice hash -> 0..1, identical in every JS engine (imul keeps 32-bit). */
function hash2(ix: number, iy: number, seed: number): number {
  let h =
    Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Periodic value noise on a gx x gy lattice; x, y in 0..1 wrap across the tile edge. */
function lattice(x: number, y: number, gx: number, gy: number, seed: number): number {
  const u = x * gx;
  const v = y * gy;
  const i0 = Math.floor(u);
  const j0 = Math.floor(v);
  const fx = smooth(u - i0);
  const fy = smooth(v - j0);
  const wrap = (n: number, g: number): number => ((n % g) + g) % g;
  const x0 = wrap(i0, gx);
  const x1 = wrap(i0 + 1, gx);
  const y0 = wrap(j0, gy);
  const y1 = wrap(j0 + 1, gy);
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/** Tileable fbm over 0..1 with a gentle contrast lift, clamped to 0..1. */
function tileFbm(x: number, y: number, cells: number, octaves: number, seed: number): number {
  let sum = 0;
  let weight = 0;
  let amp = 1;
  let g = cells;
  for (let o = 0; o < octaves; o++) {
    sum += lattice(x, y, g, g, seed + o * 101) * amp;
    weight += amp;
    amp *= 0.5;
    g *= 2;
  }
  return clamp01((sum / weight - 0.5) * 1.45 + 0.5);
}

/** Tileable ridged fbm (blade/crease relief), 0..1 with crisp high points. */
function ridged(x: number, y: number, cells: number, octaves: number, seed: number): number {
  let sum = 0;
  let weight = 0;
  let amp = 1;
  let g = cells;
  for (let o = 0; o < octaves; o++) {
    const n = lattice(x, y, g, g, seed + o * 131);
    sum += (1 - Math.abs(n * 2 - 1)) * amp;
    weight += amp;
    amp *= 0.5;
    g *= 2;
  }
  return clamp01(sum / weight);
}

interface LayerProfile {
  /** Height field sampled by the periodic Sobel normal pass. */
  height: Float32Array;
  /** Linear roughness, clamped to the layer's profile range. */
  roughness: Float32Array;
  roughnessMin: number;
  roughnessMax: number;
  bumpScale: number;
}

function asphaltProfile(size: number): LayerProfile {
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const i = py * size + px;
      const grain = hash2(px, py, 911);
      const fine = tileFbm(u, v, 64, 2, 1301);
      const patch = tileFbm(u, v, 6, 3, 2203);
      // Iso-contour of a low-frequency field gives thin wrapped crack lines.
      const crackField = tileFbm(u, v, 5, 2, 3307);
      const crack = 1 - smoothstep(0.008, 0.028, Math.abs(crackField - 0.5));
      height[i] = clamp01(
        0.44 + 0.18 * (fine - 0.5) + 0.1 * (patch - 0.5) + 0.11 * (grain - 0.5) - 0.34 * crack,
      );
      const ro = clamp01(
        0.46 + 0.85 * (patch - 0.5) + 0.55 * (fine - 0.5) + 0.6 * (grain - 0.5) + 0.3 * crack,
      );
      roughness[i] = lerp(0.76, 0.94, ro);
    }
  }
  return { height, roughness, roughnessMin: 0.76, roughnessMax: 0.94, bumpScale: 2.6 };
}

function pavingProfile(size: number): LayerProfile {
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);
  const slabs = 4;
  const bevelWidth = 0.045;
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    // Half-slab offset keeps the tile seam in the flat middle of a slab, not on a joint.
    const sv = v * slabs + 0.5;
    const sy = Math.floor(sv);
    const fy = sv - sy;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const su = u * slabs + 0.5;
      const sx = Math.floor(su);
      const fx = su - sx;
      const i = py * size + px;
      const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
      const bevel = smoothstep(0, bevelWidth, edge);
      const slabHash = hash2(((sx % slabs) + slabs) % slabs, ((sy % slabs) + slabs) % slabs, 4513);
      const slabRough = hash2(((sx % slabs) + slabs) % slabs, ((sy % slabs) + slabs) % slabs, 5209);
      const cloud = tileFbm(u, v, 4, 2, 6101);
      const grain = tileFbm(u, v, 64, 2, 7103);
      const slabHeight = 0.78 + 0.1 * (slabHash - 0.5) + 0.05 * (cloud - 0.5);
      const slabDetail = slabHeight + 0.08 * (grain - 0.5);
      height[i] = clamp01(lerp(0.2, slabDetail, bevel));
      const slabRo = lerp(
        0.8,
        0.91,
        clamp01(0.5 + 0.5 * (slabRough - 0.5) + 0.3 * (cloud - 0.5) + 0.3 * (grain - 0.5)),
      );
      roughness[i] = clamp(lerp(0.945, slabRo, bevel), 0.8, 0.95);
    }
  }
  return { height, roughness, roughnessMin: 0.8, roughnessMax: 0.95, bumpScale: 2.4 };
}

function dirtProfile(size: number): LayerProfile {
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const i = py * size + px;
      const grit = tileFbm(u, v, 48, 2, 8101);
      const clod = tileFbm(u, v, 6, 3, 8203);
      const pebbleField = lattice(u, v, 26, 26, 8305);
      const pebble = smoothstep(0.66, 0.82, pebbleField);
      const grain = hash2(px, py, 8407);
      height[i] = clamp01(
        0.36 + 0.3 * clod + 0.14 * (grit - 0.5) + 0.08 * (grain - 0.5) + 0.3 * pebble,
      );
      const ro = clamp01(
        0.56 + 0.8 * (grit - 0.5) + 0.5 * (clod - 0.5) + 0.5 * (grain - 0.5) - 0.6 * pebble,
      );
      roughness[i] = lerp(0.9, 0.98, ro);
    }
  }
  return { height, roughness, roughnessMin: 0.9, roughnessMax: 0.98, bumpScale: 2.2 };
}

function grassProfile(size: number): LayerProfile {
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const i = py * size + px;
      const clod = tileFbm(u, v, 5, 3, 9101);
      const blade = ridged(u, v, 56, 2, 9203);
      const streak = lattice(u, v, 12, 48, 9307);
      const patch = tileFbm(u, v, 8, 2, 9503);
      const grain = hash2(px, py, 9409);
      height[i] = clamp01(0.18 + 0.24 * clod + 0.3 * blade + 0.1 * streak + 0.12 * (grain - 0.5));
      const ro = clamp01(
        0.52 +
          0.5 * (clod - 0.5) +
          0.35 * (blade - 0.5) +
          0.4 * (grain - 0.5) -
          0.2 * (patch - 0.5),
      );
      roughness[i] = lerp(0.86, 0.96, ro);
    }
  }
  return { height, roughness, roughnessMin: 0.86, roughnessMax: 0.96, bumpScale: 3.2 };
}

function sandProfile(size: number): LayerProfile {
  const height = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const i = py * size + px;
      const warp = tileFbm(u, v, 4, 2, 10101);
      // Integer band count + periodic warp keeps the ripple field seamless in v.
      const ripple = 0.5 + 0.5 * Math.sin(TAU * (8 * v + 0.45 * warp));
      const grains = tileFbm(u, v, 64, 2, 10203);
      const grain = hash2(px, py, 10307);
      const wetField = tileFbm(u, v, 5, 3, 10409);
      const wet = smoothstep(0.54, 0.78, wetField);
      const pebbleField = lattice(u, v, 30, 30, 10501);
      const pebble = smoothstep(0.72, 0.86, pebbleField);
      height[i] = clamp01(
        0.32 + 0.36 * ripple + 0.1 * (grains - 0.5) + 0.06 * (grain - 0.5) + 0.12 * pebble,
      );
      const fineRo = 0.025 * (grains - 0.5) * 2 + 0.02 * (grain - 0.5) * 2;
      const dry = 0.82 + fineRo;
      const sheen = 0.5 + fineRo;
      roughness[i] = clamp(lerp(dry, sheen, wet) - 0.08 * pebble * wet, 0.42, 0.86);
    }
  }
  return { height, roughness, roughnessMin: 0.42, roughnessMax: 0.86, bumpScale: 3.4 };
}

function buildLayerProfile(layer: GroundPbrLayer, size: number): LayerProfile {
  switch (layer) {
    case 'asphalt':
      return asphaltProfile(size);
    case 'paving':
      return pavingProfile(size);
    case 'dirt':
      return dirtProfile(size);
    case 'grass':
      return grassProfile(size);
    case 'sand':
      return sandProfile(size);
  }
}

/** RGBA8 pixels of one seamless ground layer; pure and deterministic. */
export function buildGroundLayerPixels(layer: GroundPbrLayer, size = GROUND_PBR_SIZE): Uint8Array {
  const profile = buildLayerProfile(layer, size);
  const { height, roughness, roughnessMin, roughnessMax, bumpScale } = profile;
  const out = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    const yPrev = ((py - 1 + size) % size) * size;
    const yCur = py * size;
    const yNext = ((py + 1) % size) * size;
    for (let px = 0; px < size; px++) {
      const xPrev = (px - 1 + size) % size;
      const xNext = (px + 1) % size;
      const i = yCur + px;
      const tl = height[yPrev + xPrev]!;
      const tc = height[yPrev + px]!;
      const tr = height[yPrev + xNext]!;
      const ml = height[yCur + xPrev]!;
      const mr = height[yCur + xNext]!;
      const bl = height[yNext + xPrev]!;
      const bc = height[yNext + px]!;
      const br = height[yNext + xNext]!;
      const sobelX = tr + 2 * mr + br - (tl + 2 * ml + bl);
      const sobelY = bl + 2 * bc + br - (tl + 2 * tc + tr);
      let nx = -sobelX * bumpScale;
      let ny = -sobelY * bumpScale;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      nx *= inv;
      ny *= inv;
      const rough = clamp(roughness[i]!, roughnessMin, roughnessMax);
      const offset = i * 4;
      out[offset] = Math.round(clamp01(nx * 0.5 + 0.5) * 255);
      out[offset + 1] = Math.round(clamp01(ny * 0.5 + 0.5) * 255);
      out[offset + 2] = Math.round(rough * 255);
      out[offset + 3] = Math.round(clamp01(height[i]!) * 255);
    }
  }
  return out;
}

export interface GroundPbrTextures {
  array: RawTexture2DArray | null;
  layers: Record<GroundPbrLayer, RawTexture>;
  detailDiffuse: Partial<Record<GroundPbrLayer, BaseTexture>>;
  detailNormalRoughness: Partial<Record<GroundPbrLayer, BaseTexture>>;
  dispose(): void;
}

const groundTextures = new WeakMap<Scene, GroundPbrTextures>();

/** Shared scene ground textures (5 layer tiles + optional WebGL2 2D array). */
export function getGroundPbrTextures(scene: Scene): GroundPbrTextures {
  const known = groundTextures.get(scene);
  if (known) return known;
  const size = GROUND_PBR_SIZE;
  const layerBytes = size * size * 4;
  const layers = {} as Record<GroundPbrLayer, RawTexture>;
  const engine = scene.getEngine();
  const packed =
    (engine as { webGLVersion?: number }).webGLVersion === 1
      ? null
      : new Uint8Array(layerBytes * GROUND_PBR_LAYERS.length);
  GROUND_PBR_LAYERS.forEach((layer, index) => {
    const data = buildGroundLayerPixels(layer, size);
    packed?.set(data, index * layerBytes);
    const texture = new RawTexture(
      data,
      size,
      size,
      Constants.TEXTUREFORMAT_RGBA,
      scene,
      true,
      false,
      Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,
      Constants.TEXTURETYPE_UNSIGNED_BYTE,
    );
    texture.name = `city-ground-${layer}`;
    texture.wrapU = Constants.TEXTURE_WRAP_ADDRESSMODE;
    texture.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
    texture.gammaSpace = false;
    texture.anisotropicFilteringLevel = 4;
    layers[layer] = texture;
  });

  let array: RawTexture2DArray | null = null;
  if (packed) {
    try {
      const tex = new RawTexture2DArray(
        packed,
        size,
        size,
        GROUND_PBR_LAYERS.length,
        Constants.TEXTUREFORMAT_RGBA,
        scene,
        true,
        false,
        Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,
        Constants.TEXTURETYPE_UNSIGNED_BYTE,
      );
      if ((tex as unknown as { _texture?: unknown })._texture) {
        tex.name = 'city-ground-pbr-array';
        tex.wrapU = Constants.TEXTURE_WRAP_ADDRESSMODE;
        tex.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
        tex.gammaSpace = false;
        tex.anisotropicFilteringLevel = 4;
        array = tex;
      } else {
        tex.dispose();
      }
    } catch {
      // A failed array allocation can still use the separate layer tiles.
      array = null;
    }
  }

  const detailDiffuse: Partial<Record<GroundPbrLayer, BaseTexture>> = {};
  const detailNormalRoughness: Partial<Record<GroundPbrLayer, BaseTexture>> = {};
  const detailTextures: BaseTexture[] = [];
  let disposed = false;
  const handle: GroundPbrTextures = {
    array,
    layers,
    detailDiffuse,
    detailNormalRoughness,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (groundTextures.get(scene) === handle) groundTextures.delete(scene);
      array?.dispose();
      for (const layer of GROUND_PBR_LAYERS) {
        layers[layer].dispose();
        delete detailDiffuse[layer];
        delete detailNormalRoughness[layer];
      }
      for (const texture of detailTextures) texture.dispose();
      detailTextures.length = 0;
    },
  };
  const disposeOnOwner = (): void => handle.dispose();
  for (const layer of GROUND_PBR_LAYERS) {
    layers[layer].onDisposeObservable.addOnce(disposeOnOwner);
  }
  array?.onDisposeObservable.addOnce(disposeOnOwner);
  groundTextures.set(scene, handle);

  if (canLoadBrowserAssets(scene)) {
    const loadDetail = (
      url: string,
      name: string,
      layer: GroundPbrLayer,
      target: Partial<Record<GroundPbrLayer, BaseTexture>>,
      gammaSpace: boolean,
    ): void => {
      const texture = new Texture(
        url,
        scene,
        false,
        true,
        Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,
      );
      texture.name = name;
      texture.wrapU = Constants.TEXTURE_WRAP_ADDRESSMODE;
      texture.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
      texture.gammaSpace = gammaSpace;
      texture.anisotropicFilteringLevel = 4;
      detailTextures.push(texture);
      texture.onDisposeObservable.addOnce(disposeOnOwner);
      texture.onLoadObservable.addOnce(() => {
        if (disposed) return;
        target[layer] = texture;
      });
    };
    for (const layer of GROUND_PBR_LAYERS) {
      loadDetail(
        `${GROUND_PBR_ASSET_ROOT}${layer}_diff.webp`,
        `city-ground-${layer}-detail-diffuse`,
        layer,
        detailDiffuse,
        true,
      );
      loadDetail(
        `${GROUND_PBR_ASSET_ROOT}${layer}_nr.webp`,
        `city-ground-${layer}-detail-nr`,
        layer,
        detailNormalRoughness,
        false,
      );
    }
  }
  return handle;
}

export interface TileGroundMaskRoad {
  pts: readonly (readonly [number, number])[];
  width: number;
  kind: string;
}
export interface TileGroundMaskArea {
  pts: readonly (readonly [number, number])[];
  kind: string;
}
export interface TileGroundMaskOptions {
  originX: number;
  originZ: number;
  tileSizeM: number;
  pxPerM: number;
  roads: readonly TileGroundMaskRoad[];
  areas?: readonly TileGroundMaskArea[];
}

const MASK_GRASS = 220;
const ROAD_SIDEWALK_M = 1.5;
const POLY_SAMPLES = 4;
const CH_R = 0;
const CH_G = 1;
const CH_B = 2;
const CH_A = 3;

type PxPt = readonly [number, number];

function classifyArea(kind: string): number | null {
  const k = kind.toLowerCase();
  if (/sand|beach|shore|riverbank|river|bank|water|coast|quay|pier/.test(k)) return CH_A;
  if (/sidewalk|pav|pedestrian|parking|plaza|foot|walk|concrete|courtyard|square/.test(k)) {
    return CH_B;
  }
  if (/asphalt|road|street|drive|carriage/.test(k)) return CH_G;
  if (/grass|turf|lawn|park|green|meadow|garden|forest/.test(k)) return CH_R;
  return null;
}

function isPavingRoad(kind: string): boolean {
  return /pedestrian|footway|footpath|sidewalk|walk|cycle|steps|stair|paving|plaza/.test(
    kind.toLowerCase(),
  );
}

function pointSegDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const abx = bx - ax;
  const abz = by - ay;
  const length = abx * abx + abz * abz;
  const t = length > 0 ? clamp(((px - ax) * abx + (py - ay) * abz) / length, 0, 1) : 0;
  return Math.hypot(px - (ax + abx * t), py - (ay + abz * t));
}

function distanceToPolyline(x: number, y: number, pts: readonly PxPt[]): number {
  if (pts.length === 0) return Infinity;
  if (pts.length === 1) return Math.hypot(x - pts[0]![0], y - pts[0]![1]);
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const d = pointSegDist(x, y, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

function pointInPolygon(x: number, y: number, poly: readonly PxPt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]![0];
    const yi = poly[i]![1];
    const xj = poly[j]![0];
    const yj = poly[j]![1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function blendSurface(out: Uint8Array, offset: number, target: number, coverage: number): void {
  if (coverage <= 0) return;
  const c = clamp01(coverage);
  const value = target === CH_R ? MASK_GRASS : 255;
  for (let ch = 0; ch < 4; ch++) {
    const dest = ch === target ? value : 0;
    out[offset + ch] = Math.round(out[offset + ch]! * (1 - c) + dest * c);
  }
}

/**
 * Deterministic RGBA8 tile mask: R grass, G asphalt carriageway, B concrete/paving
 * sidewalk, A sand/water-edge bank. Surface weights crossfade with anti-aliased coverage.
 */
export function rasterizeTileGroundMask(opts: TileGroundMaskOptions): Uint8Array {
  const { originX, originZ, tileSizeM, pxPerM, roads, areas = [] } = opts;
  const size = Math.round(tileSizeM * pxPerM);
  if (!Number.isFinite(size) || size <= 0 || !Number.isFinite(pxPerM) || pxPerM <= 0) {
    return new Uint8Array();
  }
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) out[i * 4] = MASK_GRASS;
  const toPx = (pt: readonly [number, number]): PxPt => [
    (pt[0] - originX) * pxPerM,
    (pt[1] - originZ) * pxPerM,
  ];

  // Roads first: asphalt carriageway with soft sidewalk margin, or paving-width roads.
  for (const road of roads) {
    const pts = road.pts.map(toPx);
    if (pts.length === 0) continue;
    const half = (Math.max(0, road.width) * pxPerM) / 2;
    const pavingRoad = isPavingRoad(road.kind);
    const margin = pavingRoad ? 0 : ROAD_SIDEWALK_M * pxPerM;
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (const p of pts) {
      if (p[0] < minX) minX = p[0];
      if (p[1] < minZ) minZ = p[1];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] > maxZ) maxZ = p[1];
    }
    const reach = half + margin + 1;
    const x0 = Math.max(0, Math.floor(minX - reach));
    const x1 = Math.min(size - 1, Math.ceil(maxX + reach));
    const z0 = Math.max(0, Math.floor(minZ - reach));
    const z1 = Math.min(size - 1, Math.ceil(maxZ + reach));
    for (let py = z0; py <= z1; py++) {
      const cy = py + 0.5;
      for (let px = x0; px <= x1; px++) {
        const cx = px + 0.5;
        const d = distanceToPolyline(cx, cy, pts);
        if (d > half + margin + 1) continue;
        const offset = (py * size + px) * 4;
        if (pavingRoad) {
          blendSurface(out, offset, CH_B, half - d + 0.5);
        } else {
          blendSurface(out, offset, CH_B, half + margin - d + 0.5);
          blendSurface(out, offset, CH_G, half - d + 0.5);
        }
      }
    }
  }

  // Explicit area polygons override the road pass.
  for (const area of areas) {
    if (area.pts.length < 3) continue;
    const channel = classifyArea(area.kind);
    if (channel === null) continue;
    const poly = area.pts.map(toPx);
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (const p of poly) {
      if (p[0] < minX) minX = p[0];
      if (p[1] < minZ) minZ = p[1];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] > maxZ) maxZ = p[1];
    }
    const x0 = Math.max(0, Math.floor(minX));
    const x1 = Math.min(size - 1, Math.ceil(maxX));
    const z0 = Math.max(0, Math.floor(minZ));
    const z1 = Math.min(size - 1, Math.ceil(maxZ));
    const samples = POLY_SAMPLES * POLY_SAMPLES;
    for (let py = z0; py <= z1; py++) {
      for (let px = x0; px <= x1; px++) {
        let inside = 0;
        for (let sy = 0; sy < POLY_SAMPLES; sy++) {
          const y = py + (sy + 0.5) / POLY_SAMPLES;
          for (let sx = 0; sx < POLY_SAMPLES; sx++) {
            const x = px + (sx + 0.5) / POLY_SAMPLES;
            if (pointInPolygon(x, y, poly)) inside++;
          }
        }
        if (inside > 0) {
          blendSurface(out, (py * size + px) * 4, channel, inside / samples);
        }
      }
    }
  }
  return out;
}
