import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { corridorAtlas } from '../../src/app/corridor-navigation';
import { createCorridorStreets } from '../../src/app/corridor-streets';
import { DEFAULT_CITY_MAP_BOUNDS } from '../../src/drive/city-places';

const routes = Object.keys(corridorAtlas);
const street = (name: string, z: number) => [
  name,
  [
    [0, z],
    [60, z],
  ],
];
const labels = () =>
  Response.json({
    ...Object.fromEntries(routes.map(name => [name, []])),
    poltava: [street('Південна', 20000)],
    sumy: [street('Північна', -20000)],
  });

test('the eager atlas and the street file cover the same routes in the same order', async () => {
  const file = Bun.file(new URL('../../src/app/corridor-streets.json', import.meta.url));
  expect(Object.keys(await file.json())).toEqual(routes);
  for (const route of Object.values(corridorAtlas)) expect(route).not.toHaveProperty('streets');
});

test('partial builds keep unbuilt streets and replace even an empty rebuilt list', async () => {
  const root = mkdtempSync(join(tmpdir(), 'survey-'));
  try {
    const previous = join(root, 'corridor-streets.json');
    const stage = join(root, 'stage');
    mkdirSync(stage);
    const atlas = join(stage, 'corridor-atlas.json');
    const keep = [street('Перша', 5), street('Друга', 0)];
    writeFileSync(previous, JSON.stringify({ south: [street('Стара', 10)], north: keep }));
    writeFileSync(
      atlas,
      JSON.stringify({
        north: { roads: [1] },
        south: { roads: [2], streets: [] },
      }),
    );
    const script = fileURLToPath(new URL('../../../map/survey/split-atlas.py', import.meta.url));
    execFileSync('python3', ['-B', script, atlas, previous]);
    expect(await Bun.file(atlas).json()).toEqual({ north: { roads: [1] }, south: { roads: [2] } });
    const rows = await Bun.file(join(stage, 'corridor-streets.json')).json();
    expect(Object.keys(rows)).toEqual(['north', 'south']);
    expect(rows).toEqual({ north: keep, south: [] });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('local movement skips street downloads and an approach from any edge starts one', async () => {
  const { x0, z0, size } = DEFAULT_CITY_MAP_BOUNDS;
  for (const [x, z] of [
    [x0 + 500, 0],
    [x0 + size - 500, 0],
    [0, z0 + 500],
    [0, z0 + size - 500],
  ] as const) {
    let calls = 0;
    const streets = createCorridorStreets(async () => {
      calls++;
      return labels();
    });
    await streets.preload(0, 0);
    expect(calls).toBe(0);
    await streets.preload(x, z);
    expect(calls).toBe(1);
    await streets.preload(0, 20000);
    expect(calls).toBe(1);
  }
});

test('a late response serves the current pose after a second jump', async () => {
  let resolve!: (response: Response) => void;
  const pending = new Promise<Response>(done => (resolve = done));
  const streets = createCorridorStreets(() => pending);
  const first = streets.preload(0, 20000);
  expect(streets.preload(0, -20000)).toBe(first);
  expect(streets.nearest(0, -20000)).toBeNull();
  resolve(labels());
  await first;
  expect(streets.nearest(0, -20000)).toBe('Північна');
  expect(streets.nearest(0, 20000)).toBe('Південна');
});

test('failed or incomplete downloads retry on later visits without polling every HUD update', async () => {
  let now = 0;
  let calls = 0;
  const streets = createCorridorStreets(
    async () => {
      calls++;
      if (calls === 1) return new Response('', { status: 503 });
      if (calls === 2) return Response.json({ sumy: [] });
      return labels();
    },
    () => now,
  );
  await streets.preload(0, 20000);
  now += 250;
  await streets.preload(0, 20000);
  expect(calls).toBe(1);
  now += 6000;
  await streets.preload(0, 20000);
  expect(streets.nearest(0, 20000)).toBeNull();
  now += 6000;
  await streets.preload(0, 20000);
  expect(calls).toBe(3);
  expect(streets.nearest(0, 20000)).toBe('Південна');
});
