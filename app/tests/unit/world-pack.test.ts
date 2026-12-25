import { expect, test } from 'bun:test';
import { legacyPack, parsePackManifest, parseWorldIndex } from '../../src/app/world-pack';
import type { WorldChunkManifest } from '../../src/app/world-chunks';

const HASH = 'a1b2c3d4';

test('root index parses packs with bounds, tier and hash', () => {
  const index = parseWorldIndex({
    format: 2,
    release: '0.2.0',
    cell: 920,
    packs: [
      { id: 'base-ua', tier: 'base', url: 'p/base-ua/pack.json', hash: HASH },
      {
        id: 'town/okhtyrka',
        tier: 'town',
        url: 'p/town-okhtyrka/pack.json',
        bounds: [-4600, -4600, 4600, 4600],
      },
      {
        id: 'corridor/okh-pol',
        tier: 'corridor',
        url: 'p/corridor-okh-pol/pack.json',
        route: 'r/okh-pol.json',
      },
    ],
  });
  expect(index?.packs.map(p => p.id)).toEqual(['base-ua', 'town/okhtyrka', 'corridor/okh-pol']);
  expect(index?.packs[1]?.bounds).toEqual([-4600, -4600, 4600, 4600]);
});

test('malformed indexes are rejected instead of yielding a broken world', () => {
  expect(parseWorldIndex({ format: 1, packs: [] })).toBeNull();
  expect(
    parseWorldIndex({
      format: 2,
      packs: [
        { id: 'a', url: 'p/a.json' },
        { id: 'a', url: 'p/b.json' },
      ],
    }),
  ).toBeNull();
  expect(
    parseWorldIndex({ format: 2, packs: [{ id: 'a', url: 'p/a.json', tier: 'country' }] }),
  ).toBeNull();
  expect(
    parseWorldIndex({ format: 2, packs: [{ id: 'a', url: 'p/a.json', bounds: [1, 1, 0, 0] }] }),
  ).toBeNull();
});

test('pack manifest turns sparse hashed tiles into the runtime tile list', () => {
  const pack = parsePackManifest({
    format: 2,
    pack: 'town/okhtyrka',
    spawn: '4_4',
    tileSize: 920,
    tiles: {
      '4_4': {
        near: { file: 't/l0/4_4.a.glb', hash: HASH, bytes: 1000, triangles: 200 },
        far: { file: 't/l1/4_4.b.glb', hash: HASH, bytes: 500, triangles: 80 },
        bounds: [0, 0, 920, 920],
        meta: 'm/4_4.c.bin',
      },
      '4_5': {
        near: { file: 't/l0/4_5.d.glb', hash: HASH, bytes: 900, triangles: 150 },
        bounds: [0, 920, 920, 1840],
      },
    },
  });
  expect(pack?.manifest.spawn).toBe('4_4');
  expect(pack?.manifest.tileSize).toBe(920);
  expect(pack?.manifest.chunks).toHaveLength(2);
  expect(pack?.manifest.chunks[0]).toMatchObject({
    id: '4_4',
    glb: 't/l0/4_4.a.glb',
    bytes: 1000,
    triangles: 200,
    centre: [460, 460],
    bounds: [0, 0, 920, 920],
    far: { glb: 't/l1/4_4.b.glb', bytes: 500, triangles: 80 },
  });
  expect(parsePackManifest({ format: 2, pack: 'town/x', spawn: '9_9', tiles: {} })).toBeNull();
  expect(
    parsePackManifest({
      format: 2,
      pack: 'town/x',
      spawn: '1_1',
      tiles: { '1_1': { near: { file: 'a.glb', hash: 'nope', bytes: 1 } } },
    }),
  ).toBeNull();
});

test('format-1 manifest can be wrapped as one pack without changing tiles', () => {
  const manifest: WorldChunkManifest = {
    spawn: '0_0',
    chunks: [{ id: '0_0', glb: 'okhtyrka-0_0.glb', bytes: 10, triangles: 1, centre: [0, 0] }],
  };
  const pack = legacyPack('town/okhtyrka', manifest);
  expect(pack.manifest).toBe(manifest);
  expect(pack.pack).toBe('town/okhtyrka');
});
