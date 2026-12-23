import { describe, expect, test } from 'bun:test';
import { Constants } from '@babylonjs/core/Engines/constants';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import {
  InternalTexture,
  InternalTextureSource,
} from '@babylonjs/core/Materials/Textures/internalTexture';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Scene } from '@babylonjs/core/scene';
import { createSkyEnvironment } from '../../src/render/pbr-env';

const CUBE_SIZE = 64;
const FACE_BYTES = CUBE_SIZE * CUBE_SIZE * 4;

type RawCubeFactory = (
  data: ArrayBufferView[] | null,
  size: number,
  format?: number,
  type?: number,
  generateMipMaps?: boolean,
  invertY?: boolean,
  samplingMode?: number,
  compression?: string | null,
) => InternalTexture;

function createNullScene(): { engine: NullEngine; scene: Scene } {
  const engine = new NullEngine();
  // NullEngine overrides createRawTexture but not createRawCubeTexture; mirror the 2D stub so
  // RawCubeTexture can be exercised headlessly while leaving the CPU face buffers inspectable.
  (engine as unknown as { createRawCubeTexture: RawCubeFactory }).createRawCubeTexture = (
    data,
    size,
    format = Constants.TEXTUREFORMAT_RGBA,
    type = Constants.TEXTURETYPE_UNSIGNED_BYTE,
    generateMipMaps = false,
    invertY = false,
    samplingMode = Texture.TRILINEAR_SAMPLINGMODE,
    compression = null,
  ) => {
    const texture = new InternalTexture(engine, InternalTextureSource.CubeRaw);
    texture.isCube = true;
    texture.width = size;
    texture.height = size;
    texture.baseWidth = size;
    texture.baseHeight = size;
    texture.format = format;
    texture.type = type;
    texture.generateMipMaps = generateMipMaps;
    texture.samplingMode = samplingMode;
    texture.invertY = invertY;
    texture._compression = compression;
    texture._bufferViewArray = data;
    texture.isReady = true;
    return texture;
  };
  return { engine, scene: new Scene(engine) };
}

function cubeFaces(cube: RawCubeTexture): ArrayBufferView[] {
  expect(cube._texture).not.toBeNull();
  const faces = cube._texture!._bufferViewArray;
  expect(faces).not.toBeNull();
  expect(faces!.length).toBe(6);
  for (const face of faces!) {
    expect(face).toBeInstanceOf(Uint8Array);
    expect(face.byteLength).toBe(FACE_BYTES);
  }
  return faces!;
}

function pixel(face: ArrayBufferView, x: number, y: number): [number, number, number, number] {
  const data = face as Uint8Array;
  const offset = (y * CUBE_SIZE + x) * 4;
  return [data[offset]!, data[offset + 1]!, data[offset + 2]!, data[offset + 3]!];
}

function averageBrightness(faces: ArrayBufferView[]): number {
  let sum = 0;
  let count = 0;
  for (const face of faces) {
    const data = face as Uint8Array;
    for (let i = 0; i < data.length; i += 4) {
      sum += (data[i]! + data[i + 1]! + data[i + 2]!) / 3;
      count++;
    }
  }
  return sum / count;
}

function checkCubeHeader(cube: RawCubeTexture): ArrayBufferView[] {
  expect(cube.gammaSpace).toBe(true);
  expect(cube.sphericalPolynomial).not.toBeNull();
  const internal = cube._texture!;
  expect(internal.isCube).toBe(true);
  expect(internal.width).toBe(CUBE_SIZE);
  expect(internal.height).toBe(CUBE_SIZE);
  expect(internal.format).toBe(Constants.TEXTUREFORMAT_RGBA);
  expect(internal.type).toBe(Constants.TEXTURETYPE_UNSIGNED_BYTE);
  expect(internal.generateMipMaps).toBe(true);
  expect(internal.invertY).toBe(false);
  expect(internal.samplingMode).toBe(Texture.TRILINEAR_SAMPLINGMODE);
  return cubeFaces(cube);
}

describe('procedural PBR environment', () => {
  test('builds day and night 64x64 RGBA8 cubemaps with spherical polynomials', () => {
    const { engine, scene } = createNullScene();
    try {
      const env = createSkyEnvironment(scene);

      env.apply({ quality: 'high', night: false });
      const day = scene.environmentTexture;
      expect(day).toBeInstanceOf(RawCubeTexture);
      const dayCube = day as RawCubeTexture;
      expect(dayCube.name).toBe('pbr-env-day');
      const dayFaces = checkCubeHeader(dayCube);

      const zenith = pixel(dayFaces[2]!, CUBE_SIZE / 2, CUBE_SIZE / 2);
      expect(zenith[2]!).toBeGreaterThan(zenith[0]!);
      expect(zenith[0]! / 255).toBeCloseTo(0.28, 1);
      expect(zenith[1]! / 255).toBeCloseTo(0.49, 1);
      expect(zenith[2]! / 255).toBeCloseTo(0.84, 1);

      const ground = pixel(dayFaces[3]!, CUBE_SIZE / 2, CUBE_SIZE / 2);
      expect(ground[0]! / 255).toBeCloseTo(0.26, 1);
      expect(ground[1]! / 255).toBeCloseTo(0.25, 1);
      expect(ground[2]! / 255).toBeCloseTo(0.22, 1);
      for (const face of dayFaces) {
        const data = face as Uint8Array;
        for (let i = 3; i < data.length; i += 4) expect(data[i]).toBe(255);
      }

      env.apply({ quality: 'high', night: true });
      const night = scene.environmentTexture;
      expect(night).toBeInstanceOf(RawCubeTexture);
      expect(night).not.toBe(dayCube);
      const nightCube = night as RawCubeTexture;
      expect(nightCube.name).toBe('pbr-env-night');
      const nightFaces = checkCubeHeader(nightCube);

      expect(averageBrightness(nightFaces)).toBeGreaterThan(0);
      expect(averageBrightness(nightFaces)).toBeLessThan(averageBrightness(dayFaces));
      const nightZenith = pixel(nightFaces[2]!, CUBE_SIZE / 2, CUBE_SIZE / 2);
      expect(nightZenith[2]!).toBeGreaterThan(nightZenith[0]!);
      expect(nightZenith[0]! / 255).toBeLessThan(0.1);

      env.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('lights the city by hour and quality', () => {
    const { engine, scene } = createNullScene();
    try {
      const env = createSkyEnvironment(scene);
      const intensity = (quality: 'low' | 'high', night: boolean) => {
        env.apply({ quality, night });
        return scene.environmentIntensity;
      };
      expect(intensity('high', false)).toBeCloseTo(0.62, 10);
      expect(intensity('low', false)).toBeCloseTo(0.25, 10);
      expect(intensity('high', true)).toBeCloseTo(0.14, 10);
      env.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
