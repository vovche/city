import type { IGLTF } from 'babylonjs-gltf2interface';
import { makeTilePacket } from '../../src/render/tile-pack';

export const atlasName = 'atlases/0123456789abcdef.webp';
export function triangle(textured = false) {
  const bin = new Uint8Array(104);
  new Float32Array(bin.buffer, 0, 9).set([-1, 0, 0, 1, 0, 0, 0, 1, 0]);
  new Float32Array(bin.buffer, 36, 9).set([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  new Float32Array(bin.buffer, 72, 6).set([0, 0, 1, 0, 0.5, 1]);
  new Uint16Array(bin.buffer, 96, 3).set([0, 1, 2]);
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes: [
      { name: 'wall-a', mesh: 0 },
      { name: 'wall-b', mesh: 1, translation: [3, 0, -1] },
    ],
    meshes: [0, 1].map(() => ({
      primitives: [
        { attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 },
      ],
    })),
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      [0, 36],
      [36, 36],
      [72, 24],
      [96, 6],
    ].map(([byteOffset, byteLength]) => ({ buffer: 0, byteOffset, byteLength })),
    accessors: ['VEC3', 'VEC3', 'VEC2', 'SCALAR'].map((type, i) => ({
      type,
      count: 3,
      componentType: i === 3 ? 5123 : 5126,
      bufferView: i,
      ...(i === 0 ? { min: [-1, 0, 0], max: [1, 1, 0] } : {}),
    })),
    materials: [
      {
        name: 'house_facade_tex',
        doubleSided: true,
        alphaMode: 'MASK',
        alphaCutoff: 0.25,
        emissiveFactor: [0, 0.25, 0.5],
        pbrMetallicRoughness: {
          baseColorFactor: [0.5, 0.75, 1, 0.75],
          metallicFactor: 0.125,
          roughnessFactor: 0.625,
          ...(textured ? { baseColorTexture: { index: 0 } } : {}),
        },
      },
    ],
    ...(textured
      ? {
          images: [{ uri: atlasName }],
          textures: [{ sampler: 0, source: 0 }],
          samplers: [{ magFilter: 9729, minFilter: 9987 }],
        }
      : {}),
  } as IGLTF;
  return { json, bin };
}

export function tilePacket(textured = false): ArrayBuffer {
  const { json, bin } = triangle(textured);
  const packet = makeTilePacket(json, bin.length)!;
  packet.body.set(bin);
  return packet.buffer;
}

export function glbOf(json: IGLTF, bin: Uint8Array): ArrayBuffer {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const len = Math.ceil(text.length / 4) * 4;
  const bytes = new Uint8Array(28 + len + bin.length);
  new Uint32Array(bytes.buffer, 0, 5).set([0x46546c67, 2, bytes.length, len, 0x4e4f534a]);
  bytes.fill(32, 20, 20 + len);
  bytes.set(text, 20);
  new Uint32Array(bytes.buffer, 20 + len, 2).set([bin.length, 0x004e4942]);
  bytes.set(bin, 28 + len);
  return bytes.buffer;
}
