// City height map for the Okhtyrka "poor man's Lumen" (W3-HF): loads the PNG + JSON written by
// map/generator/build_heightfield.py once and keeps one GPU texture per scene.
//
// Pixel layout (RGBA8): R = building height above its terrain / heightScale, G = terrain elevation
// over groundMin..groundMin+groundRange, A = 255. Row 0 is the smallest z, column 0 the smallest x.
import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Scene } from '@babylonjs/core/scene';

export interface HeightfieldMeta {
  image: string;
  size: number;
  x0: number;
  z0: number;
  width: number;
  depth: number;
  heightScale: number;
  groundMin: number;
  groundRange: number;
}

export interface CityHeightfield {
  meta: HeightfieldMeta;
  /** size * size * 4 bytes, RGBA. */
  rgba: Uint8Array;
}

/** The map of one scene: its texture, raw pixels for CPU queries and the bounds the shader needs. */
export interface HeightfieldState {
  meta: HeightfieldMeta;
  texture: RawTexture;
  rgba: Uint8Array;
}

/** Sample a channel (0=R building height, 1=G terrain, 2=B wet, 3=A sky visibility), 0..255. */
function sampleChannel(
  meta: HeightfieldMeta,
  rgba: Uint8Array,
  x: number,
  z: number,
  channel: number,
): number {
  const size = meta.size;
  const u = ((x - meta.x0) / meta.width) * size - 0.5;
  const v = ((z - meta.z0) / meta.depth) * size - 0.5;
  const ix = Math.floor(u);
  const iz = Math.floor(v);
  const fx = Math.min(Math.max(u - ix, 0), 1);
  const fz = Math.min(Math.max(v - iz, 0), 1);
  const at = (px: number, pz: number): number => {
    const cx = Math.min(Math.max(px, 0), size - 1);
    const cz = Math.min(Math.max(pz, 0), size - 1);
    return rgba[(cz * size + cx) * 4 + channel]!;
  };
  const a = at(ix, iz);
  const b = at(ix + 1, iz);
  const c = at(ix, iz + 1);
  const d = at(ix + 1, iz + 1);
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
}

/**
 * Top of whatever stands at world (x, z): terrain plus the building/roof height of the map,
 * metres. Null outside the map; the same RG channels the heightfield shader reads.
 */
export function heightfieldTopAt(
  meta: HeightfieldMeta,
  rgba: Uint8Array,
  x: number,
  z: number,
): number | null {
  if (x < meta.x0 || z < meta.z0 || x > meta.x0 + meta.width || z > meta.z0 + meta.depth)
    return null;
  if (rgba.length !== meta.size * meta.size * 4) return null;
  const ground = meta.groundMin + (sampleChannel(meta, rgba, x, z, 1) / 255) * meta.groundRange;
  // R stores building height above terrain divided by heightScale; byte*heightScale = metres.
  const building = sampleChannel(meta, rgba, x, z, 0) * meta.heightScale;
  return ground + building;
}

const stateByScene = new WeakMap<Scene, HeightfieldState>();

export function getHeightfieldState(scene: Scene): HeightfieldState | undefined {
  return stateByScene.get(scene);
}

/** Terrain height of the scene's map at world (x, z), m; null outside the map or without one. */
export function heightfieldGroundAt(scene: Scene, x: number, z: number): number | null {
  const state = stateByScene.get(scene);
  if (!state) return null;
  const { meta, rgba } = state;
  if (x < meta.x0 || z < meta.z0 || x > meta.x0 + meta.width || z > meta.z0 + meta.depth)
    return null;
  return meta.groundMin + (sampleChannel(meta, rgba, x, z, 1) / 255) * meta.groundRange;
}

function finitePositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** Validates the JSON next to the PNG; null for anything that is not a usable map description. */
export function parseHeightfieldMeta(raw: unknown): HeightfieldMeta | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  const ok =
    m.format === 1 &&
    typeof m.image === 'string' &&
    Number.isInteger(m.size) &&
    finitePositive(m.size) &&
    typeof m.x0 === 'number' &&
    typeof m.z0 === 'number' &&
    finitePositive(m.width) &&
    finitePositive(m.depth) &&
    finitePositive(m.heightScale) &&
    typeof m.groundMin === 'number' &&
    finitePositive(m.groundRange);
  if (!ok) return null;
  return {
    image: m.image as string,
    size: m.size as number,
    x0: m.x0 as number,
    z0: m.z0 as number,
    width: m.width as number,
    depth: m.depth as number,
    heightScale: m.heightScale as number,
    groundMin: m.groundMin as number,
    groundRange: m.groundRange as number,
  };
}

async function decodeRgba(blob: Blob, size: number): Promise<Uint8Array | null> {
  const bitmap = await createImageBitmap(blob, {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  if (bitmap.width !== size || bitmap.height !== size) return null;
  const canvas = new OffscreenCanvas(size, size);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Uint8Array(context.getImageData(0, 0, size, size).data.buffer);
}

/** Maps started before the scene was ready for them, one use each. */
const started = new Map<string, Promise<CityHeightfield | null>>();

/** Downloads and decodes ahead; the next `loadCityHeightfield` of the same URL gets the result. */
export function preloadCityHeightfield(jsonUrl: string): void {
  if (!started.has(jsonUrl)) started.set(jsonUrl, readHeightfield(jsonUrl));
}

/**
 * Loads `<base>/heightfield.json` and its PNG. Resolves null when the package ships no map (or it
 * is malformed): the look then stays off and nothing else changes.
 */
export function loadCityHeightfield(jsonUrl: string): Promise<CityHeightfield | null> {
  const early = started.get(jsonUrl);
  started.delete(jsonUrl);
  return early ?? readHeightfield(jsonUrl);
}

async function readHeightfield(jsonUrl: string): Promise<CityHeightfield | null> {
  try {
    const response = await fetch(jsonUrl);
    if (!response.ok) return null;
    const meta = parseHeightfieldMeta(await response.json());
    if (!meta) return null;
    // Classic can draw without this optional map. Skip its PNG if we cannot read the pixels.
    if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function')
      return null;
    const imageUrl = new URL(
      meta.image,
      new URL(jsonUrl, globalThis.location?.href ?? 'http://x/'),
    );
    const image = await fetch(imageUrl);
    if (!image.ok) return null;
    const rgba = await decodeRgba(await image.blob(), meta.size);
    return rgba ? { meta, rgba } : null;
  } catch {
    return null;
  }
}

/** Uploads the map as a bilinear clamped texture and remembers it for the scene. */
export function attachHeightfield(scene: Scene, map: CityHeightfield): HeightfieldState {
  const existing = stateByScene.get(scene);
  if (existing) return existing;
  const state = upload(scene, map);
  stateByScene.set(scene, state);
  return state;
}

/** Allocate before switching the city. The current shader and the camera keep seeing the old map. */
export function stageHeightfield(scene: Scene, map: CityHeightfield) {
  const state = upload(scene, map);
  let pending = true;
  return {
    commit() {
      if (!pending) return;
      pending = false;
      const old = stateByScene.get(scene);
      stateByScene.set(scene, state);
      old?.texture.dispose();
    },
    discard() {
      if (pending) state.texture.dispose();
      pending = false;
    },
  };
}

function upload(scene: Scene, map: CityHeightfield): HeightfieldState {
  const { size } = map.meta;
  if (map.rgba.length !== size * size * 4) throw new Error('heightfield: pixel data size mismatch');
  const texture = new RawTexture(
    map.rgba,
    size,
    size,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    false,
    false,
    Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
  );
  texture.name = 'okhtyrka-heightfield';
  texture.wrapU = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  texture.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  return { meta: map.meta, texture, rgba: map.rgba };
}
