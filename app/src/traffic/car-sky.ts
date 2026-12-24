// What the cars reflect: a small panorama mask drawn once, coloured live by the city sky. Red is
// how much of the sky a street hides, green are the clouds, blue the lit windows at night.
import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';

export const CAR_SKY_WIDTH = 256;
export const CAR_SKY_HEIGHT = 128;
const HOUSE_COLUMNS = 34;
const LOWEST_ROOF = 0.05;
const ROOF_SPREAD = 0.2;

const fract = (x: number): number => x - Math.floor(x);
const noise = (x: number, y: number): number => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);

/** Smooth noise that repeats after `period` in x. */
function softNoise(x: number, y: number, period: number): number {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  const [fx, fy] = [smooth(x - ix), smooth(y - iy)];
  const at = (dx: number, dy: number): number => noise((ix + dx) % period, iy + dy);
  const low = at(0, 0) + (at(1, 0) - at(0, 0)) * fx;
  const high = at(0, 1) + (at(1, 1) - at(0, 1)) * fx;
  return low + (high - low) * fy;
}

/** RGBA8, the bottom row (straight down) first. */
export function carSkyPixels(): Uint8Array {
  const data = new Uint8Array(CAR_SKY_WIDTH * CAR_SKY_HEIGHT * 4);
  for (let y = 0; y < CAR_SKY_HEIGHT; y++) {
    const up = (2 * (y + 0.5)) / CAR_SKY_HEIGHT - 1;
    for (let x = 0; x < CAR_SKY_WIDTH; x++) {
      const around = (x + 0.5) / CAR_SKY_WIDTH;
      const column = Math.floor(around * HOUSE_COLUMNS);
      // Houses, gaps between them and the soft crowns of trees.
      const house = noise(column, 7) > 0.3 ? LOWEST_ROOF + ROOF_SPREAD * noise(column, 3) : 0.03;
      const trees = 0.02 + 0.14 * softNoise(around * 24, 1.5, 24) ** 2;
      const hidden = up < Math.max(house, trees) ? 1 : 0;
      const clouds =
        0.65 * softNoise(around * 8, up * 5 + 9, 8) + 0.35 * softNoise(around * 20, up * 13, 20);
      const window =
        hidden && up > 0.012 && up < house - 0.02 && noise(x >> 1, y + 90) > 0.86 ? 1 : 0;
      const at = (y * CAR_SKY_WIDTH + x) * 4;
      data[at] = hidden * 255;
      data[at + 1] = Math.round(Math.min(1, Math.max(0, (clouds - 0.42) * 3.2)) * 255);
      data[at + 2] = window * 255;
      data[at + 3] = 255;
    }
  }
  return data;
}

const skies = new WeakMap<Scene, { texture: Texture; users: number }>();

/** The panorama of a scene, shared by all its car materials. */
export function acquireCarSky(scene: Scene): Texture {
  let sky = skies.get(scene);
  if (!sky) {
    const texture = new RawTexture(
      carSkyPixels(),
      CAR_SKY_WIDTH,
      CAR_SKY_HEIGHT,
      Constants.TEXTUREFORMAT_RGBA,
      scene,
      true,
      false,
      Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,
    );
    texture.name = 'cars/sky';
    texture.wrapU = Texture.WRAP_ADDRESSMODE;
    texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    skies.set(scene, (sky = { texture, users: 0 }));
  }
  sky.users++;
  return sky.texture;
}

/** The last material takes the picture with it. */
export function releaseCarSky(scene: Scene): void {
  const sky = skies.get(scene);
  if (!sky || --sky.users > 0) return;
  skies.delete(scene);
  sky.texture.dispose();
}
