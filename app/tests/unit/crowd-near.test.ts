// Full bodies arrive while driving: each frame does one short step, and nobody uses them too early.
import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd, type CrowdDecoder } from '../../src/render/avatars/crowd-data';
import { VERTEX_WORDS } from '../../src/render/avatars/crowd-format';
import { GEOMETRY_TEXTURE_WIDTH } from '../../src/render/avatars/crowd-material';
import { createNearSteps, UPLOAD_ROWS } from '../../src/render/avatars/crowd-near';
import { createCrowdRowPool } from '../../src/render/avatars/crowd-rows';

const read = (name: string): Promise<Uint8Array> =>
  Bun.file(resolve(import.meta.dir, '../../public/people/crowd', name)).bytes();

test('near bodies are unpacked one piece per frame and used after the last one', async () => {
  const data = await parseCrowd(await read('crowd.bin'), MeshoptDecoder);
  const { base, near } = data.manifest;
  let work = 0;
  const decoder: CrowdDecoder = {
    ready: MeshoptDecoder.ready,
    decodeVertexBuffer: (...args) => {
      work++;
      MeshoptDecoder.decodeVertexBuffer(...args);
    },
    decodeIndexBuffer: (...args) => {
      work++;
      MeshoptDecoder.decodeIndexBuffer(...args);
    },
  };
  const strips: [number, number][] = [];
  const step = createNearSteps(data, await read('crowd-near.bin'), decoder, (from, to) => {
    work++;
    strips.push([from, to]);
  });
  const before = data.vertices.slice(0, base.vertices * VERTEX_WORDS);
  let ready = false;
  for (let frame = 0; !ready && frame < 100; frame++) {
    expect(data.nearReady).toBe(false);
    work = 0;
    ready = step();
    expect(work).toBe(1);
  }
  expect(data.nearReady).toBe(true);

  // The strips touch each other and cover exactly the rows with near vertices.
  expect(strips[0]![0]).toBe(Math.floor(base.vertices / GEOMETRY_TEXTURE_WIDTH));
  expect(strips.at(-1)![1]).toBe(
    Math.ceil((base.vertices + near.vertices) / GEOMETRY_TEXTURE_WIDTH),
  );
  strips.forEach(([from, to], i) => {
    expect(to - from).toBeLessThanOrEqual(UPLOAD_ROWS);
    if (i > 0) expect(from).toBe(strips[i - 1]![1]);
  });

  expect(data.vertices.slice(0, before.length)).toEqual(before);
  const { first, count } = data.manifest.shapes[0]!.parts.head![0]!;
  for (const index of data.indices.subarray(first, first + count))
    expect(index).toBeGreaterThanOrEqual(base.vertices);
});

test('the row of somebody who left waits for the next index list', () => {
  const pool = createCrowdRowPool(3);
  expect([pool.take(), pool.take()]).toEqual([0, 1]);
  pool.retire(0);
  expect(pool.free()).toBe(1);
  expect(pool.take()).toBe(2);
  expect(pool.free()).toBe(0);
  pool.release();
  expect(pool.take()).toBe(0);
});
