// Procedural image-based lighting for PBR materials. A tiny CPU-built cubemap gives the
// city a sky/ground bounce without shipping HDR assets, and its spherical polynomial is
// computed once so tree-shaken builds can supply diffuse irradiance.
import { Constants } from '@babylonjs/core/Engines/constants';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import '@babylonjs/core/Materials/Textures/baseTexture.polynomial';
import { CubeMapToSphericalPolynomialTools } from '@babylonjs/core/Misc/HighDynamicRange/cubemapToSphericalPolynomial';
import type { Scene } from '@babylonjs/core/scene';
import type { Quality } from './quality-levels';

type Rgb = readonly [number, number, number];
type Vec3 = readonly [number, number, number];
type CubeFaces = [Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array];

const SKY_CUBE_SIZE = 64;
const CUBE_FACE_COUNT = 6;
const BYTES_PER_PIXEL = 4;
const SKY_FALLOFF_EXPONENT = 0.55;
const GROUND_TRANSITION = 0.08;

const DAY_HORIZON: Rgb = [0.76, 0.83, 0.9];
const DAY_ZENITH: Rgb = [0.28, 0.49, 0.84];
const DAY_SKYLINE: Rgb = [0.88, 0.84, 0.78];
const DAY_GROUND: Rgb = [0.26, 0.25, 0.22];
const DAY_SKYLINE_STRENGTH = 0.12;
const DAY_SKYLINE_FALLOFF = 0.035;
const SUN_BLOOM: Rgb = [1, 0.92, 0.78];
const SUN_BLOOM_CORE = 0.32;
const SUN_BLOOM_HALO = 0.08;

const NIGHT_HORIZON: Rgb = [0.1, 0.13, 0.26];
const NIGHT_ZENITH: Rgb = [0.025, 0.035, 0.1];
const NIGHT_GROUND: Rgb = [0.025, 0.027, 0.038];
const MOON_GLOW: Rgb = [0.66, 0.76, 1];
const MOON_GLOW_CORE = 0.3;
const MOON_GLOW_HALO = 0.05;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function normalize(x: number, y: number, z: number): Vec3 {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

const SUN_DIRECTION = normalize(10, 9.5, 8);
const MOON_DIRECTION = normalize(-8, 10, 6);

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function addScaled(base: Rgb, tint: Rgb, scale: number): Rgb {
  return [base[0] + tint[0] * scale, base[1] + tint[1] * scale, base[2] + tint[2] * scale];
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function horizonBlendWeight(elevation: number): number {
  return Math.pow(clamp01(elevation), SKY_FALLOFF_EXPONENT);
}

function daySkyColor(direction: Vec3, elevation: number): Rgb {
  let color = mix(DAY_HORIZON, DAY_ZENITH, horizonBlendWeight(elevation));
  const skyline = DAY_SKYLINE_STRENGTH * Math.exp(-Math.max(0, elevation) / DAY_SKYLINE_FALLOFF);
  color = mix(color, DAY_SKYLINE, skyline);
  if (elevation >= 0) {
    const cosSun = Math.max(0, dot(direction, SUN_DIRECTION));
    const bloom = SUN_BLOOM_CORE * Math.pow(cosSun, 120) + SUN_BLOOM_HALO * Math.pow(cosSun, 10);
    return addScaled(color, SUN_BLOOM, bloom);
  }
  return mix(color, DAY_GROUND, smoothstep(0, GROUND_TRANSITION, -elevation));
}

function nightSkyColor(direction: Vec3, elevation: number): Rgb {
  const color = mix(NIGHT_HORIZON, NIGHT_ZENITH, horizonBlendWeight(elevation));
  if (elevation >= 0) {
    const cosMoon = Math.max(0, dot(direction, MOON_DIRECTION));
    const glow = MOON_GLOW_CORE * Math.pow(cosMoon, 160) + MOON_GLOW_HALO * Math.pow(cosMoon, 12);
    return addScaled(color, MOON_GLOW, glow);
  }
  return mix(color, NIGHT_GROUND, smoothstep(0, GROUND_TRANSITION, -elevation));
}

function skyColor(direction: Vec3, night: boolean): Rgb {
  const elevation = direction[1];
  return night ? nightSkyColor(direction, elevation) : daySkyColor(direction, elevation);
}

/** Cube face order matches RawCubeTexture: +X, -X, +Y, -Y, +Z, -Z. */
function faceDirection(face: number, u: number, v: number): Vec3 {
  let x: number;
  let y: number;
  let z: number;
  switch (face) {
    case 0:
      x = 1;
      y = -v;
      z = -u;
      break;
    case 1:
      x = -1;
      y = -v;
      z = u;
      break;
    case 2:
      x = u;
      y = 1;
      z = v;
      break;
    case 3:
      x = u;
      y = -1;
      z = -v;
      break;
    case 4:
      x = u;
      y = -v;
      z = 1;
      break;
    default:
      x = -u;
      y = -v;
      z = -1;
      break;
  }
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

function toByte(value: number): number {
  return Math.round(clamp01(value) * 255);
}

function buildSkyFaces(night: boolean): CubeFaces {
  const faceBytes = SKY_CUBE_SIZE * SKY_CUBE_SIZE * BYTES_PER_PIXEL;
  const faces: CubeFaces = [
    new Uint8Array(faceBytes),
    new Uint8Array(faceBytes),
    new Uint8Array(faceBytes),
    new Uint8Array(faceBytes),
    new Uint8Array(faceBytes),
    new Uint8Array(faceBytes),
  ];
  for (let face = 0; face < CUBE_FACE_COUNT; face++) {
    const data = faces[face]!;
    for (let y = 0; y < SKY_CUBE_SIZE; y++) {
      const v = ((y + 0.5) / SKY_CUBE_SIZE) * 2 - 1;
      for (let x = 0; x < SKY_CUBE_SIZE; x++) {
        const u = ((x + 0.5) / SKY_CUBE_SIZE) * 2 - 1;
        const color = skyColor(faceDirection(face, u, v), night);
        const offset = (y * SKY_CUBE_SIZE + x) * BYTES_PER_PIXEL;
        data[offset] = toByte(color[0]);
        data[offset + 1] = toByte(color[1]);
        data[offset + 2] = toByte(color[2]);
        data[offset + 3] = 255;
      }
    }
  }
  return faces;
}

function createSkyCube(scene: Scene, name: string, night: boolean): RawCubeTexture {
  const faces = buildSkyFaces(night);
  const cube = new RawCubeTexture(
    scene,
    faces,
    SKY_CUBE_SIZE,
    Constants.TEXTUREFORMAT_RGBA,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  cube.name = name;
  cube.gammaSpace = true;
  cube.sphericalPolynomial = CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({
    size: SKY_CUBE_SIZE,
    format: Constants.TEXTUREFORMAT_RGBA,
    type: Constants.TEXTURETYPE_UNSIGNED_BYTE,
    gammaSpace: true,
    right: faces[0],
    left: faces[1],
    up: faces[2],
    down: faces[3],
    front: faces[4],
    back: faces[5],
  });
  return cube;
}

export interface SkyEnvironment {
  apply(opts: { quality: Quality; night: boolean }): void;
  dispose(): void;
}

function environmentIntensity(opts: Parameters<SkyEnvironment['apply']>[0]): number {
  if (opts.night) return 0.14;
  return opts.quality === 'low' ? 0.25 : 0.62;
}

export function createSkyEnvironment(scene: Scene): SkyEnvironment {
  const dayCube = createSkyCube(scene, 'pbr-env-day', false);
  const nightCube = createSkyCube(scene, 'pbr-env-night', true);
  let disposed = false;
  return {
    apply(opts) {
      scene.environmentTexture = opts.night ? nightCube : dayCube;
      scene.environmentIntensity = environmentIntensity(opts);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (scene.environmentTexture === dayCube || scene.environmentTexture === nightCube) {
        scene.environmentTexture = null;
      }
      dayCube.dispose();
      nightCube.dispose();
    },
  };
}
