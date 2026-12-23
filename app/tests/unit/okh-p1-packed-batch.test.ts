import { expect, test } from 'bun:test';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import {
  mergeOutdoorBatches,
  mergeOutdoorBatchesIncremental,
  type BatchableWorld,
} from '../../src/render/outdoor-batches';
import { TileBudget } from '../../src/render/tile-budget';

function triangle(scene: Scene, index: number) {
  const mesh = new Mesh('static/city/c1_2/part' + index, scene);
  const material = new StandardMaterial('paint', scene);
  material.diffuseColor.set(0.91, 0.4, index * 0.17);
  mesh.material = material;
  mesh.scaling.setAll(1.75 + index);
  mesh.position.set(0.12, -2, 3.5 + index);
  const borrowed: Uint8Array[] = [];
  function attribute(
    kind: string,
    ArrayType: typeof Int16Array | typeof Int8Array,
    type: number,
    max: number,
  ) {
    const size = ArrayType.BYTES_PER_ELEMENT;
    const base = index === 0 ? 0 : 10;
    const offset = 6;
    // Nonzero padding between triples and no padding after the last one.
    const length = offset + 11 * size;
    const backing = new ArrayBuffer(base + length + (base ? 32 : 0));
    const data = base ? new Uint8Array(backing, base, length) : backing;
    new ArrayType(backing, base + offset, 11).set([
      -max - 1,
      max,
      -max,
      55,
      0,
      1,
      -1,
      67,
      size === 2 ? 1005 : 113, // Detect missing Float32 rounding before translation.
      -89,
      37,
    ]);
    borrowed.push(new Uint8Array(backing));
    mesh.setVerticesBuffer(
      new VertexBuffer(scene.getEngine(), data, kind, {
        size: 3,
        stride: 4 * size,
        offset,
        useBytes: true,
        type,
        normalized: true,
      }),
      true,
      3,
    );
  }
  attribute('position', Int16Array, VertexBuffer.SHORT, 32767);
  attribute('normal', Int8Array, VertexBuffer.BYTE, 127);
  const indices = new Uint16Array([2, 1, 0]);
  mesh.setIndices(indices);
  borrowed.push(new Uint8Array(indices.buffer));
  const reads: string[] = [];
  const read = mesh.getVerticesData.bind(mesh);
  mesh.getVerticesData = (kind, ...args) => {
    reads.push(kind);
    return read(kind, ...args);
  };
  return { mesh, borrowed, reads };
}

async function merge(
  scene: Scene,
  hidden: boolean,
  configure: (mesh: Mesh, index: number) => void,
) {
  const parts = [0, 1, 2].map(i => triangle(scene, i));
  const meshes = parts.map(({ mesh, reads }, i) => {
    configure(mesh, i);
    mesh.isVisible = !hidden;
    reads.length = 0;
    return mesh;
  });
  const borrowed = parts.flatMap(part => part.borrowed);
  const before = borrowed.map(bytes => bytes.slice());
  const world: BatchableWorld = { staticMeshes: meshes, outdoorMeshes: meshes, outdoorRevision: 0 };
  const stats = hidden
    ? await mergeOutdoorBatchesIncremental(
        scene,
        world,
        new TileBudget(scene),
        new Map(meshes.map(mesh => [mesh, true])),
      )
    : mergeOutdoorBatches(scene, world);
  expect(stats.batches).toBe(1);
  expect(borrowed).toEqual(before);
  const batch = world.outdoorMeshes[0]!;
  const bits = ['position', 'normal', 'color'].map(kind => {
    const values = batch.getVerticesData(kind)!;
    expect(values).toBeInstanceOf(Float32Array);
    return new Uint8Array((values as Float32Array).buffer);
  });
  return { bits, indices: Array.from(batch.getIndices()!), reads: parts.map(part => part.reads) };
}

test('hidden packed parts bypass float extraction and match Babylon byte for byte in a mixed batch', async () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    function configure(mesh: Mesh, i: number) {
      if (i === 1) mesh.rotation.y = 1e-6;
    }
    const reference = await merge(scene, false, configure);
    const result = await merge(scene, true, configure);
    expect(result.bits).toEqual(reference.bits);
    expect(result.indices).toEqual([2, 1, 0, 5, 4, 3, 8, 7, 6]);
    expect(reference.reads).toEqual(Array(3).fill(['position', 'normal']));
    expect(result.reads).toEqual([[], ['position', 'normal'], []]);
  } finally {
    engine.dispose();
  }
});

test('unsupported transforms and extra attributes keep Babylon extraction', async () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const transforms = await merge(scene, true, (mesh, i) => {
      if (i === 0) mesh.scaling.x = 2;
      if (i === 1) mesh.scaling.setAll(-1);
      if (i === 2) mesh.rotation.z = 1e-10;
    });
    expect(transforms.reads).toEqual(Array(3).fill(['position', 'normal']));
    for (const kind of ['uv', 'uv2', 'color', 'extra']) {
      const result = await merge(scene, true, mesh => {
        const size = kind === 'color' ? 4 : 2;
        mesh.setVerticesData(kind, new Float32Array(3 * size), false, size);
      });
      for (const reads of result.reads) {
        expect(reads).toContain('position');
        expect(reads).toContain('normal');
      }
    }
  } finally {
    engine.dispose();
  }
});

test('invalid packed layouts fall back even when backing storage has spare bytes', async () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    for (const kind of ['position', 'normal']) {
      for (const change of [
        { normalized: false },
        { type: VertexBuffer.FLOAT },
        { byteStride: 12 },
        { byteOffset: -1 },
        { getSize: () => 4 },
        { getIsInstanced: () => true },
        { getData: () => null },
        { getData: () => [] },
        {
          getData: () =>
            new Uint8Array(new ArrayBuffer(64), 10, 6 + 11 * (kind === 'position' ? 2 : 1) - 1),
        },
        ...(kind === 'position'
          ? [{ byteOffset: 5 }, { getData: () => new Uint8Array(new ArrayBuffer(64), 1) }]
          : []),
      ]) {
        const result = await merge(scene, true, mesh => {
          // Expose invalid metadata only to the fast reader. Geometry still has valid fallback data.
          const get = mesh.getVertexBuffer.bind(mesh);
          const invalid = Object.assign(Object.create(get(kind)!), change);
          mesh.getVertexBuffer = (name, ...args) => (name === kind ? invalid : get(name, ...args));
        });
        expect(result.reads).toEqual(Array(3).fill(['position', 'normal']));
      }
    }
  } finally {
    engine.dispose();
  }
});
