import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { decodeMeshoptGlb, isCompleteGlb } from '../../src/render/tile-decode';
import {
  HEADER_WORDS,
  InvalidBinaryTileError,
  isBinaryTile,
  readBinaryTile,
} from '../../src/render/tile-binary';
import { glbOf, triangle, tilePacket } from './tile-binary-fixture';
import * as trace from '../../tools/city-frame-trace';

const path = new URL('../../src/render/world-import.ts', import.meta.url);
const source = readFileSync(path, 'utf8');
function transform(code = source) {
  const hook = trace.cityTracePlugin().transform as (code: string, path: string) => string;
  return hook(code, path.pathname);
}

function glb() {
  const { json, bin } = triangle();
  return glbOf(json, bin);
}

function harness() {
  const bench = trace.createCityTrace();
  bench.start();
  const mock = {
    sibling: async () => tilePacket(),
    direct: async (buffer: ArrayBuffer) => {
      readBinaryTile(buffer);
      return { meshes: [] };
    },
    loader: async () => ({ meshes: [] }),
    worker: async (): Promise<ArrayBuffer> => tilePacket(),
    decode: async () => glb(),
  };
  const code = transform();
  const ts = new Bun.Transpiler({ loader: 'ts' });
  const load = new Function(
    'bench',
    'mock',
    'glb',
    'isCompleteGlb',
    'isBinaryTile',
    'InvalidBinaryTileError',
    ts.transformSync(`
    const HttpError=class extends Error {};
    const resolveCachedBlob = async () => new Blob([glb()]);
    const partialCityImport = () => ({discard() {}}), atlasUrlResolver = () => {};
    const sibling = () => mock.sibling(), direct = (scene, url, buffer) => mock.direct(buffer);
    ${code.slice(code.indexOf('async function modelSource'), code.indexOf('async function sibling'))}
    ${code.slice(code.indexOf('function newMaterials')).replace('export async', 'async')}
    return importChunk;
  `),
  )(bench, mock, glb, isCompleteGlb, isBinaryTile, InvalidBinaryTileError);
  const run = (sidecar?: number, workerBinaryTiles = true) =>
    load(
      { useRightHandedSystem: true, materials: [], transformNodes: [] },
      '/okhtyrka/region-1_2.glb',
      glb().byteLength,
      () => {},
      {
        workerBinaryTiles,
        decodeTile: Object.assign(mock.decode, { loadSource: mock.worker }),
        importMeshes: mock.loader,
      },
      sidecar,
      bench.begin('a', 'near'),
      'staged',
    );
  const types = (name: string) =>
    bench.events.filter(e => e.kind === 'tile' && e.name === name).map(e => e.type);
  return { mock, run, types, bench };
}

test('direct success and recovered glTF belong to separate requests for the same tile', async () => {
  const { mock, run, types, bench } = harness();
  await run();
  expect(types('importer')).toEqual(['bct1']);
  mock.worker = async () => tilePacket().slice(0, -1);
  mock.loader = async () => {
    expect(types('importer')).toEqual(['bct1']);
    return { meshes: [] };
  };
  await run();
  expect(types('importAttempt')).toEqual(['bct1', 'bct1', 'gltf']);
  expect(types('importer')).toEqual(['bct1', 'gltf']);
  expect(types('fallbackReason')).toEqual(['damagedPacket']);
  for (const name of ['bct1Import', 'recovery', 'glbLoader']) {
    expect(bench.events).toContainEqual(
      expect.objectContaining({ name, tile: 2, clock: 'wall', end: expect.any(Number) }),
    );
  }
  expect(trace.importSummary(bench.events, 1)).toEqual({ importer: 'bct1', fallbackReason: null });
  expect(trace.importSummary(bench.events, 2)).toEqual({
    importer: 'gltf',
    fallbackReason: 'damagedPacket',
  });
});

test('terminal loader failure never records success', async () => {
  const { mock, run, types, bench } = harness();
  mock.worker = async () => glb();
  mock.loader = async () => {
    throw Error('loader');
  };
  await expect(run()).rejects.toThrow('loader');
  expect(types('importAttempt')).toEqual(['gltf']);
  expect(types('importer')).toEqual([]);
  expect(trace.importSummary(bench.events, 1)).toEqual({
    importer: null,
    fallbackReason: 'unsupportedGlb',
  });
});

for (const reason of ['damagedSidecar', 'workerCrash', 'decodeFailure', 'damagedPacket']) {
  test('glTF recovery after ' + reason, async () => {
    const { mock, run, types } = harness();
    mock.sibling = async () => tilePacket().slice(0, -1);
    mock.worker = async () => {
      if (reason === 'workerCrash') throw Error('tile worker crashed');
      if (reason === 'damagedPacket') return new ArrayBuffer(0);
      return Object.assign(glb(), { __cityFallback: true });
    };
    await run(reason === 'damagedSidecar' ? tilePacket().byteLength - 1 : undefined);
    expect(types('fallbackReason')).toEqual([reason]);
    expect(types('importer')).toEqual(['gltf']);
  });
}

test('import hooks reject missing or duplicated direct markers', () => {
  const marker = 'return await direct(scene, url, input.buffer);';
  for (const replacement of ['', marker + marker])
    expect(() => transform(source.replace(marker, replacement))).toThrow('marker');
});

test('ordinary worker GLB is a glTF success without fallback', async () => {
  const { mock, run, types, bench } = harness();
  mock.worker = async () => glb();
  await run(undefined, false);
  expect(types('importAttempt')).toEqual(['gltf']);
  expect(trace.importSummary(bench.events, 1)).toEqual({ importer: 'gltf', fallbackReason: null });
});

test('sidecar length failure precedes any direct attempt', async () => {
  const { mock, run, types } = harness();
  mock.sibling = async () => {
    throw Error('BCT1 size mismatch');
  };
  await run(2);
  expect(types('importAttempt')).toEqual(['gltf']);
  expect(types('fallbackReason')).toEqual(['damagedSidecar']);
});

for (const sidecar of [false, true]) {
  test(
    'non-validation failure during ' + (sidecar ? 'sidecar' : 'direct') + ' import',
    async () => {
      const { mock, run, types, bench } = harness();
      mock.direct = async () => {
        throw Error('atlas /private?token=secret');
      };
      await run(sidecar ? tilePacket().byteLength : undefined);
      expect(types('importAttempt')).toEqual(['bct1', 'gltf']);
      expect(types('importer')).toEqual(['gltf']);
      expect(types('fallbackReason')).toEqual([
        sidecar ? 'sidecarImportFailed' : 'directImportFailed',
      ]);
      expect(JSON.stringify(bench.events)).not.toContain('secret');
    },
  );
}

for (const truncated of [true, false]) {
  test((truncated ? 'truncated' : 'complete') + ' worker GLB fallback', async () => {
    const { mock, run, types } = harness();
    mock.worker = async () => (truncated ? glb().slice(0, 12) : glb());
    await run();
    expect(types('recovery')).toHaveLength(truncated ? 1 : 0);
    expect(types('importAttempt')).toEqual(['gltf']);
    expect(types('importer')).toEqual(['gltf']);
    expect(types('fallbackReason')).toEqual([truncated ? 'damagedPacket' : 'unsupportedGlb']);
  });
}

function chunkedGlb(order: string) {
  const source = glb();
  const binAt = 20 + new DataView(source).getUint32(12, true);
  const chunks = [
    new Uint8Array(source, 0, 12),
    ...Array.from(order, type =>
      type === 'J'
        ? new Uint8Array(source, 12, binAt - 12)
        : type === 'B'
          ? new Uint8Array(source, binAt)
          : new Uint8Array(new Uint32Array([4, 0x12345678, 0]).buffer),
    ),
  ];
  const result = new Uint8Array(chunks.reduce((n, chunk) => n + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  new DataView(result.buffer).setUint32(8, result.length, true);
  return result.buffer;
}

const decoder = {
  decodeGltfBuffer() {
    throw Error('uncompressed fixture');
  },
};
for (const order of ['JJB', 'JBJ', 'JBB', 'JXB']) {
  test('worker skips packing and recovers once for GLB chunks ' + order, async () => {
    const { mock, run, types } = harness();
    const input = chunkedGlb(order);
    const reply = await decodeMeshoptGlb(input, decoder, true);
    expect(reply).toBe(input);
    expect(isCompleteGlb(reply)).toBe(false);
    mock.worker = async () => reply;
    await run();
    expect(types('recovery')).toHaveLength(1);
    expect(types('importAttempt')).toEqual(['gltf']);
    expect(types('fallbackReason')).toEqual(['damagedPacket']);
  });
}

test('JSON alone and trailing unknown GLB chunks remain supported', async () => {
  for (const order of ['J', 'JX', 'JBXX']) expect(isCompleteGlb(chunkedGlb(order))).toBe(true);
  expect(isBinaryTile(await decodeMeshoptGlb(chunkedGlb('JBXX'), decoder, true))).toBe(true);
});

for (const sidecar of [true, false]) {
  for (const fault of ['utf8', 'alignment', 'downstream']) {
    test(
      (sidecar ? 'sidecar' : 'worker') + ' attributes ' + fault + ' at the parser boundary',
      async () => {
        const { mock, run, types } = harness();
        const packet = tilePacket();
        const row = new Uint32Array(packet, HEADER_WORDS * 4);
        if (fault === 'utf8') new Uint8Array(packet)[row[0]!] = 0xff;
        if (fault === 'alignment') row[4] = row[4]! + 1;
        if (fault !== 'downstream') {
          try {
            readBinaryTile(packet);
            throw Error('accepted invalid packet');
          } catch (error) {
            expect(error).toBeInstanceOf(InvalidBinaryTileError);
            expect((error as Error).cause).toBeInstanceOf(
              fault === 'utf8' ? TypeError : RangeError,
            );
          }
        }
        if (sidecar) mock.sibling = async () => packet;
        else mock.worker = async () => packet;
        if (fault === 'downstream')
          mock.direct = async buffer => {
            readBinaryTile(buffer);
            throw Error('Invalid BCT1 tile');
          };
        await run(sidecar ? packet.byteLength : undefined);
        expect(types('importAttempt')).toEqual(['bct1', 'gltf']);
        expect(types('fallbackReason')).toEqual([
          fault === 'downstream'
            ? sidecar
              ? 'sidecarImportFailed'
              : 'directImportFailed'
            : sidecar
              ? 'damagedSidecar'
              : 'damagedPacket',
        ]);
        expect(types('importer')).toEqual(['gltf']);
      },
    );
  }
}
