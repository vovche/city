// One small runtime-generated noise tile shared by the city sky and water (OKH realism 6/5).
//
// 256 x 256 RGBA8, deterministic and seamless (all lattices wrap):
//   R  soft fbm for the cloud base (large billows)
//   G  finer fbm for cloud detail
//   B  ripple slope X (0.5 = flat)
//   A  ripple slope Y (0.5 = flat)
// No network bytes, no dependency; the texture is uploaded once per scene.
import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Scene } from '@babylonjs/core/scene';

export const NOISE_SIZE = 256;

/** Integer lattice hash -> 0..1, identical in every JS engine (imul keeps 32-bit). */
function hash2(ix: number, iy: number, seed: number): number {
  let h =
    Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Periodic value noise on a g x g lattice; x, y in 0..1 (wraps across the tile edge). */
function lattice(x: number, y: number, g: number, seed: number): number {
  const u = x * g;
  const v = y * g;
  const i0 = Math.floor(u);
  const j0 = Math.floor(v);
  const fx = smooth(u - i0);
  const fy = smooth(v - j0);
  const wrap = (n: number): number => ((n % g) + g) % g;
  const x0 = wrap(i0);
  const x1 = wrap(i0 + 1);
  const y0 = wrap(j0);
  const y1 = wrap(j0 + 1);
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/** Tileable fbm over 0..1, normalised to 0..1 with a gentle contrast lift. */
export function fbm(x: number, y: number, cells: number, octaves: number, seed: number): number {
  let sum = 0;
  let weight = 0;
  let amp = 1;
  let g = cells;
  for (let o = 0; o < octaves; o++) {
    sum += lattice(x, y, g, seed + o * 101) * amp;
    weight += amp;
    amp *= 0.5;
    g *= 2;
  }
  return (sum / weight - 0.5) * 1.45 + 0.5;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** RGBA pixels of the shared tile; pure and deterministic (same bytes every call). */
export function buildNoisePixels(size = NOISE_SIZE): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  // Ripple height field first, so its wrapped gradient fills B/A of the same tile.
  const ripple = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      ripple[py * size + px] = fbm((px + 0.5) / size, v, 8, 3, 6101);
    }
  }
  const slope = 2.6;
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    const y0 = ((py - 1 + size) % size) * size;
    const y1 = ((py + 1) % size) * size;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const i = py * size + px;
      const x0 = (px - 1 + size) % size;
      const x1 = (px + 1) % size;
      const dx = (ripple[py * size + x1]! - ripple[py * size + x0]!) * slope;
      const dy = (ripple[y1 + px]! - ripple[y0 + px]!) * slope;
      const r = clamp01((fbm(u, v, 4, 4, 1201) - 0.5) * 1.55 + 0.5);
      const g = clamp01((fbm(u, v, 16, 3, 2303) - 0.5) * 1.6 + 0.5);
      out[i * 4] = Math.round(r * 255);
      out[i * 4 + 1] = Math.round(g * 255);
      out[i * 4 + 2] = Math.round(clamp01(0.5 + dx * 0.5) * 255);
      out[i * 4 + 3] = Math.round(clamp01(0.5 + dy * 0.5) * 255);
    }
  }
  return out;
}

const textures = new WeakMap<Scene, RawTexture>();

/** The scene's single noise tile (clouds + water share it). */
export function skyNoiseTexture(scene: Scene): RawTexture {
  const known = textures.get(scene);
  if (known) return known;
  const texture = new RawTexture(
    buildNoisePixels(),
    NOISE_SIZE,
    NOISE_SIZE,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    true,
    false,
    Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
  );
  texture.name = 'city-sky-water-noise';
  texture.wrapU = Constants.TEXTURE_WRAP_ADDRESSMODE;
  texture.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 2;
  texture.onDisposeObservable.addOnce(() => {
    if (textures.get(scene) === texture) textures.delete(scene);
  });
  textures.set(scene, texture);
  return texture;
}
