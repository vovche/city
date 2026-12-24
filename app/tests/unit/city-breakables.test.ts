// Street furniture on pages: what the worker finds, the holes it leaves, the pieces that fly.
import { describe, expect, test } from 'bun:test';
import { breakUp } from '../../src/destruction/prop-bodies';
import { VERTEX } from '../../src/destruction/shards';
import { createPagePropIndex, type PageProp } from '../../src/render/city/debris/page-prop-index';
import { readShards, writeLoose } from '../../src/render/city/debris/loose-shards';
import { createPageStage } from '../../src/render/city/debris/page-stage';
import { createGroundGrid } from '../../src/render/city/ground-grid';
import { foldNormal, LOOSE, LOOSE_STEPS, unfoldNormal } from '../../src/render/city/loose-format';
import { withoutParkedCars } from '../../src/render/city/page-cars';
import type { CityPage, PageLook } from '../../src/render/city/page-format';
import { packPage } from '../../src/render/city/page-pack';
import { findPageProps } from '../../src/render/city/page-prop-find';
import { packProps } from '../../src/render/city/page-prop-pack';
import { propId, propNumber } from '../../src/render/city/page-props';
import type { SourcePart } from '../../src/render/city/page-source';
import { createPageStore, type PageStoreParts } from '../../src/render/city/page-store';
import { planThings } from '../../src/render/city/page-things';
import type { DebrisLayer } from '../../src/render/city/debris/debris-layer';

type V3 = [number, number, number];
const BOUNDS = [-460, -460, 460, 460] as const;
const quad = (a: V3, b: V3, c: V3, d: V3): V3[] => [a, b, c, a, c, d];
const panel = (x0: number, x1: number, z: number, height: number, y = 0): V3[] =>
  quad([x0, y, z], [x1, y, z], [x1, y + height, z], [x0, y + height, z]);
const post = (x: number, z: number, half: number, height: number): V3[] => [
  ...panel(x - half, x + half, z, height),
  ...quad([x, 0, z - half], [x, 0, z + half], [x, height, z + half], [x, height, z - half]),
];

const look = (name: string): PageLook => ({
  name,
  colour: [0.5, 0.5, 0.5, 1],
  metal: 0,
  rough: 1,
  glow: [0, 0, 0],
  image: null,
});

function build(list: [material: string, corners: V3[], node?: string][]): Built {
  const looks: PageLook[] = [];
  const parts = [
    ['terrain', quad([-460, 0, -460], [460, 0, -460], [460, 0, 460], [-460, 0, 460])] as const,
    ...list,
  ].map(([material, corners, node]): SourcePart => ({
    node: node ?? `static/okhtyrka/${material}`,
    material,
    look: looks.push(look(material)) - 1,
    positions: Float32Array.from(corners.flat()),
    normals: Float32Array.from(corners.flatMap(() => [0, 0, 1])),
    // The top strip of the fence atlas: planks.
    uv: Float32Array.from(corners.flatMap(([x]) => [x, 0.95])),
    ambient: null,
    indices: Uint16Array.from(corners.map((_, i) => i)),
  }));
  const groundAt = createGroundGrid([parts[0]!], BOUNDS);
  const kept = withoutParkedCars(parts, groundAt);
  const found = findPageProps(kept, groundAt);
  const options = { id: 'a', variant: 'near' as const, bounds: BOUNDS };
  const packed = packPage({ parts: kept, looks }, planThings(kept, found), options, groundAt);
  const props = packProps(packed, found, packed.things);
  return { page: { ...packed, things: [], props }, kept };
}
interface Built {
  page: CityPage;
  kept: SourcePart[];
}

/** Two poles with a wire of two halves between them, and one wire that leaves the tile. */
const street = (): [string, V3[]][] => [
  ['fence_wood', [...panel(0, 4, 0, 1.5), ...panel(4, 8, 0, 1.5), ...panel(8, 12, 0, 1.5)]],
  ['pole_wood', [...post(20, 5, 0.12, 7.4), ...post(50, 5, 0.12, 7.4)]],
  [
    'wire',
    [
      ...quad([20, 7.2, 5], [35, 6.6, 5], [35, 6.65, 5], [20, 7.25, 5]),
      ...quad([35, 6.6, 5], [50, 7.2, 5], [50, 7.25, 5], [35, 6.65, 5]),
      ...quad([50, 7.2, 5], [80, 7.2, 5], [80, 7.25, 5], [50, 7.25, 5]),
    ],
  ],
  ['lamp_pole', post(30, -5, 0.08, 6.6)],
  ['lamp_head', panel(29.8, 30.2, -5, 0.2, 6.55)],
];

function openIndex({ page }: Built): PageProp[] {
  const index = createPagePropIndex();
  index.put('a', { props: page.props, looks: page.looks, middleX: 0, middleZ: 0 });
  const found: PageProp[] = [];
  index.forEachNear(40, 0, 60, thing => found.push(thing));
  return found;
}

/** Every call of the store does nothing; it only wants handles back. */
const gl = new Proxy({} as WebGL2RenderingContext, {
  get: (_, name) => (/^create/.test(String(name)) ? () => ({}) : () => undefined),
});
/** Uploads are done at once. */
const parts: PageStoreParts = {
  looks: { texture: {} as WebGLTexture, add: () => 0, remove: () => undefined },
  pool: { give: () => undefined } as unknown as PageStoreParts['pool'],
  uploads: { buffer: () => Promise.resolve({}) } as unknown as PageStoreParts['uploads'],
  raw: work => work(),
  onChange: () => undefined,
};

/** Corners of the shown triangles that lie in a hole. */
const holeCount = (holes: Uint32Array): number => {
  let sum = 0;
  for (let i = 0; i < holes.length; i += 2) sum += holes[i + 1]! - holes[i]!;
  return sum;
};
const noLayer = { show: () => undefined } as unknown as DebrisLayer;

test('a direction survives its two bytes', () => {
  const bytes = new Int8Array(2);
  for (const [x, y, z] of [
    [0, 1, 0],
    [0, -1, 0],
    [0.6, 0, -0.8],
    [-0.48, -0.6, 0.64],
  ] as V3[]) {
    foldNormal(x, y, z, bytes, 0);
    unfoldNormal(bytes[0]!, bytes[1]!).forEach((v, i) =>
      expect(Math.abs(v - [x, y, z][i]!)).toBeLessThan(0.02),
    );
  }
});

describe('the things of a page', () => {
  test('are the ones of the classic path, with the wires on their own', () => {
    const { page } = build(street());
    const kinds = openIndex({ page, kept: [] })
      .map(({ kind }) => kind)
      .sort();
    expect(kinds).toEqual(['fence', 'fence', 'fence', 'lamp', 'woodPole', 'woodPole']);
    expect(page.props.things).toBe(6);
    expect(page.props.wires).toBe(3);
    // The wire in the middle hangs on both poles.
    expect([...page.props.wireOf].sort()).toEqual([6, 6, 7, 7, 8]);
  });

  test('furniture of a landmark stays with it', () => {
    const { page } = build([['fence_wood', panel(0, 4, 0, 1.5), 'static/asset/hospital']]);
    expect(page.props.things).toBe(0);
  });

  test('a bench is one bench, and the pipe of a house is nothing to knock over', () => {
    const { page } = build([
      ['gate_wood', [...panel(0, 1.7, 5, 0.06, 0.4), ...panel(0, 1.7, 4.8, 0.38, 0.6)]],
      [
        'lamp_pole',
        [0.15, 1.55].flatMap(x => quad([x, 0, 4.82], [x, 0, 5.2], [x, 0.41, 5.2], [x, 0.41, 4.82])),
      ],
      ['fence_metal', post(90, 5, 0.05, 15)],
    ]);
    expect(page.props.things).toBe(1);
    const [bench] = openIndex({ page, kept: [] });
    expect(bench).toMatchObject({ kind: 'bench', hit: 'wood' });
    expect(readShards(bench!).reduce((n, { vertices }) => n + vertices.length, 0)).toBe(
      8 * 3 * VERTEX,
    );
  });

  test('two things in the same place are one', () => {
    const { page } = build([
      ['pole_wood', post(20, 5, 0.12, 7.4)],
      ['pole_wood', post(20, 5, 0.12, 7.4)],
    ]);
    expect(page.props.things).toBe(1);
    const [thing] = openIndex({ page, kept: [] });
    expect(readShards(thing!).reduce((sum, { vertices }) => sum + vertices.length, 0)).toBe(
      24 * VERTEX,
    );
  });

  test('a kiosk is told by its window', () => {
    const [x, z] = [100, 50];
    const { page } = build([
      [
        'awning_blue',
        [...panel(x - 1.25, x + 1.25, z + 1, 2.5), ...panel(x - 1.25, x + 1.25, z - 1, 2.5)],
      ],
      [
        'roof_flat',
        [...panel(x - 1.38, x + 1.38, z + 1.13, 0.16, 2.52), ...panel(-300, -200, 9, 6)],
      ],
      ['landmark_glass', panel(x - 0.72, x + 0.72, z + 1.015, 1.02, 1)],
      [
        'awning_red',
        [
          ...panel(x - 0.92, x + 0.92, z + 1.035, 0.36, 2.08),
          ...panel(x - 0.9, x + 0.9, z + 0.9, 0.3, 2),
        ],
      ],
    ]);
    expect(page.props.things).toBe(1);
    expect(propId(page.props, 0)).toBe('kiosk:100.0:50.0:0.0');
    // The long roof elsewhere is not part of it.
    expect(page.props.indices.length).toBe(36);
    // Every piece is made of whole triangles; opposite walls are two, sign and band one.
    const shards = readShards(openIndex({ page, kept: [] })[0]!);
    const sizes = shards.map(({ vertices }) => vertices.length / VERTEX).sort((a, b) => a - b);
    expect(sizes).toEqual([6, 6, 6, 6, 12]);
  });
});

test('shards keep places and lay the scan as on the standing thing', () => {
  const built = build(street());
  const fence = openIndex(built).find(
    ({ box, kind }) => kind === 'fence' && box.cx > 5 && box.cx < 7,
  )!;
  const [shard] = readShards(fence);
  const xs = shard!.vertices.filter((_, i) => i % VERTEX === 0);
  expect(Math.min(...xs)).toBeCloseTo(4, 2);
  expect(Math.max(...xs)).toBeCloseTo(8, 2);
  // Normal to +z: the scan runs along x from the middle of the tile and down.
  for (let v = 0; v < shard!.vertices.length; v += VERTEX) {
    expect(shard!.vertices[v + 6]).toBeCloseTo(shard!.vertices[v]!, 4);
    expect(shard!.vertices[v + 7]).toBeCloseTo(-shard!.vertices[v + 1]!, 4);
  }
});

test('a body is written with its number, its look and half a millimetre', () => {
  const built = build(street());
  const pole = openIndex(built).find(({ kind }) => kind === 'woodPole')!;
  const [body] = breakUp(pole, readShards(pole), { dx: 0, dz: -1, mps: 12, x: 20, z: 5 }, 0.8);
  const { vertices } = body!.shards[0]!;
  const count = vertices.length / VERTEX;
  const places = new Int16Array(count * 4);
  const surface = new ArrayBuffer(count * 16);
  writeLoose({ places, surface }, 0, vertices, 7000, 24, 5);
  for (let c = 0; c < count; c++) {
    expect(places[c * 4 + 1]! / LOOSE_STEPS).toBeCloseTo(vertices[c * VERTEX + 1]!, 3);
    expect(places[c * 4 + 3]).toBe(7000);
    expect(new Uint8Array(surface)[c * 16 + LOOSE.part - LOOSE.normal]).toBe(5);
    expect(new Uint8Array(surface)[c * 16 + LOOSE.flags - LOOSE.normal]).toBe(24);
  }
  // As high as it stood.
  expect(body!.hy * 2).toBeCloseTo(7.4, 1);
});

describe('a broken thing', () => {
  const setup = () => {
    const store = createPageStore(gl, parts);
    const put = async (): Promise<PageProp[]> => {
      const built = build(street());
      await store.put(built.page);
      return openIndex(built);
    };
    const stage = createPageStage({ layer: noLayer, setHidden: store.setHidden });
    const holes = (): number => holeCount(store.shown.get('a')?.holes ?? new Uint32Array(0));
    return { store, stage, put, holes };
  };

  test('leaves a hole of exactly its triangles and its wires', async () => {
    const { store, stage, put, holes } = setup();
    const pole = (await put()).find(({ kind, box }) => kind === 'woodPole' && box.cx < 30)!;
    stage.takeOut(pole);
    expect(holes()).toBe(0);
    stage.flush();
    // Four triangles of the pole, two halves of the wire.
    expect(holes()).toBe((4 + 4) * 3);
    const before = store.revision;
    stage.takeOut(pole);
    stage.flush();
    expect(store.revision).toBe(before);
  });

  test('stays broken while its tile is away, also behind a far tile', async () => {
    const { store, stage, put, holes } = setup();
    const lamp = (await put()).find(({ kind }) => kind === 'lamp')!;
    expect(stage.lampHeads(lamp)).toHaveLength(1);
    expect(stage.lampHeads(lamp)[0]!.y).toBeCloseTo(6.65, 2);
    stage.takeOut(lamp);
    stage.flush();
    const missing = holes();
    expect(missing).toBe(6 * 3);
    await store.put({ ...build([]).page, variant: 'far' });
    expect(holes()).toBe(0);
    store.remove('a');
    const again = (await put()).find(({ kind }) => kind === 'lamp')!;
    expect(again.key).toBe(lamp.key);
    expect(holes()).toBe(missing);
    // It can stand up again with the thing of the page that went away.
    stage.putBack(lamp);
    stage.flush();
    expect(holes()).toBe(0);
  });

  test('a wire hangs again only with the last of its poles', async () => {
    const { store, stage, put, holes } = setup();
    const poles = (await put()).filter(({ kind }) => kind === 'woodPole');
    for (const pole of poles) stage.takeOut(pole);
    stage.flush();
    expect(holes()).toBe((8 + 6) * 3);
    store.remove('a');
    await put();
    stage.putBack(poles[0]!);
    stage.flush();
    expect(holes()).toBe((4 + 6) * 3);
    stage.putBack(poles[1]!);
    stage.flush();
    expect(holes()).toBe(0);
  });
});

describe('baked cars', () => {
  /** A body on wheels, m. */
  const car = (x: number): [string, V3[]][] => [
    ['car_red', panel(x, x + 4.5, 50, 1.4, 0.2)],
    ['car_tyre', panel(x + 0.5, x + 1, 50, 0.5)],
  ];
  const names = (list: [string, V3[]][]): string[] =>
    build(list)
      .kept.map(({ material }) => material)
      .slice(1);

  test('go, also bumper to bumper', () => {
    expect(names([...car(0), ...car(4.5), ...car(9)])).toEqual([]);
  });
  test('stay when they are long or hang in the air: those are buildings', () => {
    const list: [string, V3[]][] = [
      ...car(0),
      ['car_blue', panel(100, 109, 50, 0.4)],
      ['car_light', panel(200, 202, 50, 0.4, 5)],
      ['car_dark', panel(300, 303, 50, 0.4)],
      ['car_glass', panel(400, 401, 50, 0.4, 5)],
    ];
    expect(names(list)).toEqual(['car_blue', 'car_light']);
  });
});

test('names of things lead to their numbers', () => {
  const { page } = build(street());
  for (let n = 0; n < page.props.things + page.props.wires; n++)
    expect(propNumber(page.props, propId(page.props, n))).toBe(n);
  expect(propNumber(page.props, 'nothing')).toBeUndefined();
});
