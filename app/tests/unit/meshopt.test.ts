import { expect, test } from 'bun:test';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { meshoptForBabylon } from '../../src/render/meshopt';

test('Babylon still gets the original decoder where workers are available', () => {
  expect(meshoptForBabylon()).toBe(MeshoptDecoder);
});

test('classic GLBs decode locally even when Babylon requests a worker', async () => {
  await MeshoptEncoder.ready;
  const vertices = Uint8Array.of(3, 5, 7, 9, 1, 2, 4, 8);
  const bytes = MeshoptEncoder.encodeGltfBuffer(vertices, 2, 4, 'ATTRIBUTES');
  const worker = Object.getOwnPropertyDescriptor(globalThis, 'Worker')!;
  const original = MeshoptDecoder.useWorkers;
  try {
    Reflect.deleteProperty(globalThis, 'Worker');
    const decoder = meshoptForBabylon();
    decoder.useWorkers(1);
    expect(await decoder.decodeGltfBufferAsync(2, 4, bytes, 'ATTRIBUTES')).toEqual(vertices);
    decoder.useWorkers(0);
    expect(MeshoptDecoder.useWorkers).toBe(original);
    await expect(
      decoder.decodeGltfBufferAsync(2, 4, bytes.slice(0, 1), 'ATTRIBUTES'),
    ).rejects.toThrow();
  } finally {
    Object.defineProperty(globalThis, 'Worker', worker);
  }
});
