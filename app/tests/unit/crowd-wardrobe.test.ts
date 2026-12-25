// Clothes of the crowd against the pieces that are really in the packed file.
import { beforeAll, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd, type CrowdData } from '../../src/render/avatars/crowd-data';
import {
  CROWD_BONE_COUNT,
  PALETTE_SLOTS,
  VERTEX_WORDS,
} from '../../src/render/avatars/crowd-format';
import { VERTEX_BITS } from '../../src/render/avatars/crowd-material';
import { createNearSteps } from '../../src/render/avatars/crowd-near';
import { dress } from '../../src/render/avatars/crowd-wardrobe';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';
import { HABITS } from '../../src/render/pedestrian-traits';

const read = (name: string): Promise<Uint8Array> =>
  Bun.file(resolve(import.meta.dir, '../../public/people/crowd', name)).bytes();
let data: CrowdData;
beforeAll(async () => {
  data = await parseCrowd(await read('crowd.bin'), MeshoptDecoder);
});

test('every outfit uses pieces that exist and full palettes', () => {
  const { shapes, props } = data.manifest;
  for (const variant of PEOPLE_VARIANTS) {
    const shape = shapes.find(s => s.key === variant.shape)!;
    for (let id = 1; id <= 60; id++) {
      const habit = HABITS[id % HABITS.length]!;
      const person = { id, variant, look: 'a', habit, running: false, evening: false } as const;
      const outfit = dress(person, shape);
      for (const part of outfit.parts) expect(shape.parts[part]).toBeDefined();
      for (const prop of outfit.props) expect(props[prop]).toBeDefined();
      expect(outfit.palette).toHaveLength(PALETTE_SLOTS);
      expect(outfit.palette.every(c => Number.isInteger(c) && c >= 0 && c <= 0xffffff)).toBe(true);
      expect(outfit).toEqual(dress(person, shape));
    }
  }
});

test('indices and bones of both files stay within what the shader can address', async () => {
  const step = createNearSteps(data, await read('crowd-near.bin'), MeshoptDecoder, () => {});
  while (!step());
  const vertices = data.vertices.length / VERTEX_WORDS;
  expect(vertices).toBeLessThan(1 << VERTEX_BITS);
  let last = 0;
  for (const index of data.indices) last = Math.max(last, index);
  expect(last).toBeLessThan(vertices);
  let bone = 0;
  for (let i = 0; i < vertices; i++) {
    const word = data.vertices[i * VERTEX_WORDS + 2]!;
    bone = Math.max(bone, word & 31, (word >> 5) & 31, (word >> 10) & 31);
  }
  expect(bone).toBeLessThan(CROWD_BONE_COUNT);
  for (const { parts } of data.manifest.shapes)
    expect(parts.head![0]!.count).toBeGreaterThan(parts.head![1]!.count);
});
