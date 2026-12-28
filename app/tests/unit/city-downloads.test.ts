import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { cityWaterBed, startCityDownloads, takeEarlyJson } from '../../src/app/city-downloads';
import { createZpTreeManager } from '../../src/app/zp-trees';
import { createCityCollision, terrainHeight } from '../../src/drive/city-collision';
import { parseDriveSurface } from '../../src/drive/drive';
import { loadDriveData } from '../../src/drive/drive-data';
import { placeParkedCars } from '../../src/drive/parked-placement';
import { createStreetLocator } from '../../src/drive/street-locator';
import { loadCityHeightfield } from '../../src/render/city-heightfield';
import { buildSidewalkNetwork } from '../../src/render/pedestrian-network';
import type { PedestrianSurface } from '../../src/render/pedestrian-surface';
import type { WorldSource } from '../../src/render/world';
import { planYardTrees } from '../../src/render/yard-trees';
import { createTrafficPath } from '../../src/traffic/traffic-path';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

type Answer = unknown | (() => Response);
/** Answers by file name and records what was asked for; an unknown file is a 404. */
function serve(files: Record<string, Answer>): string[] {
  const asked: string[] = [];
  globalThis.fetch = (async (input: string | URL) => {
    const url = String(input);
    asked.push(url);
    const file = files[url.split('/').at(-1)!];
    if (typeof file === 'function') return (file as () => Response)();
    return file === undefined ? new Response('', { status: 404 }) : Response.json(file);
  }) as unknown as typeof fetch;
  return asked;
}

const house = (x: number, z: number, w: number, d: number): number[] => [
  ...[x - w, z - d, x + w, z - d, x + w, z + d, x - w, z + d],
  ...[4, 9],
];
const drive = () => ({
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: {
    x0: -500,
    z0: -500,
    cell: 100,
    n: 10,
    heights: Array.from({ length: 11 }, () => Array<number>(11).fill(12)),
  },
  buildings: Array.from({ length: 24 }, (_, i) =>
    house((i % 8) * 30, Math.floor(i / 8) * 30 + 40, 5, 4),
  ),
  // Clockwise on purpose: the reader has to turn the corners round.
  buildingParts: [[0, -5, 36, -5, 44, 5, 44, 5, 36]],
  regionBuildings: [house(400, 400, 5, 5)],
  cars: [[0, 25, 1, 0, 4.5, 1.8]],
  roads: [['residential', [...[-200, 0, 200].map(x => [x, 20])]]],
  streets: [['Київська', [...[-200, 200].map(x => [x, 20])]]],
  bridges: [[4, -20, 20, 13, 20, 20, 13]],
});
const trees = {
  format: 'bell-trees',
  version: 1,
  species: ['oak'],
  trees: [[300, 12, 300, 1, 0, 0]],
};

function manager() {
  const scene = new Scene(new NullEngine());
  const zp = createZpTreeManager({ scene });
  return {
    zp,
    load: (cityRoot: string, staged = false) =>
      zp.loadInitial({ staticMeshes: [] }, { cityRoot } as WorldSource, staged),
    dispose() {
      zp.dispose();
      scene.dispose();
    },
  };
}

describe('drive.json', () => {
  test('is downloaded and parsed once for everybody who needs it', async () => {
    const asked = serve({ 'drive.json': drive() });
    const first = loadDriveData('/once/drive.json');
    expect(loadDriveData('/once/drive.json')).toBe(first);
    expect(await loadDriveData('/once/drive.json')).toBe(await first);
    expect(asked).toEqual(['/once/drive.json']);
    await loadDriveData('/other/drive.json');
    expect(asked).toHaveLength(2);
  });

  test('a failed download is forgotten and keeps its message', async () => {
    serve({});
    await expect(loadDriveData('/flaky/drive.json')).rejects.toThrow('drive.json: HTTP 404');
    serve({ 'drive.json': () => new Response('{"cut') });
    await expect(loadDriveData('/flaky/drive.json')).rejects.toThrow();
    serve({ 'drive.json': { ok: true } });
    expect(await loadDriveData('/flaky/drive.json')).toEqual({ ok: true });
  });

  test('no reader changes the shared object', () => {
    const freeze = <T>(value: T): T => {
      if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(freeze);
      return value;
    };
    // Modules are strict: a write into a frozen object throws.
    const surface = freeze(parseDriveSurface(drive()));
    const collision = createCityCollision(surface);
    expect(collision.parkedCount()).toBe(1);
    collision.collideCircle(0, 40, 1);
    collision.takeParked(0);
    collision.releaseParked(0);
    expect(createStreetLocator(surface).nearest(0, 20)).toBe('Київська');
    const { terrain, buildings, roads } = surface;
    expect(planYardTrees({ terrain, buildings, roads: roads! }).length).toBeGreaterThan(0);
    placeParkedCars(surface.cars, [], (x, z) => terrainHeight(terrain, x, z));
    expect(createTrafficPath(surface, 3).cars).toHaveLength(3);
    createTrafficPath(surface, 3).update(0.1, { x: 0, z: 0 });
    buildSidewalkNetwork(surface as PedestrianSurface);
  });
});

describe('early downloads', () => {
  test('water depths load once per session, including a missing file', async () => {
    const session = { cityRoot: '/preview/town' };
    const asked = serve({});
    const started = cityWaterBed(session);
    expect(asked).toEqual(['/preview/town/water-bed.bin']);
    expect(cityWaterBed(session)).toBe(started);
    expect(await started).toBeNull();
    expect(await cityWaterBed(session)).toBeNull();
    expect(asked).toHaveLength(1);
    // A new session can see a newly installed bed at the same address.
    const bytes = new Uint8Array(19);
    const header = new DataView(bytes.buffer);
    header.setUint32(0, 0x31444542, true);
    header.setFloat32(4, 1, true);
    header.setUint16(8, 1, true);
    header.setUint32(10, 1, true);
    bytes[18] = 10;
    const retried = serve({ 'water-bed.bin': () => new Response(Bun.gzipSync(bytes)) });
    const next = { ...session };
    const bed = await cityWaterBed(next);
    expect(bed?.depthAt(0.5, 0.5)).toBeCloseTo(0.5);
    expect(await cityWaterBed(next)).toBe(bed);
    expect(retried).toEqual(['/preview/town/water-bed.bin']);
  });

  test('every file is requested once, side by side, however often the boot asks', async () => {
    const asked = serve({ 'drive.json': drive(), 'trees.json': trees });
    startCityDownloads('/boot', { trees: true });
    startCityDownloads('/boot', { trees: true });
    const files = ['/boot/drive.json', '/boot/heightfield.json', '/boot/trees.json'];
    // All in flight before any of them has answered.
    expect([...asked].sort()).toEqual(files);
    // The package has no height map: that answer is used too, not asked for again.
    expect(await loadCityHeightfield('/boot/heightfield.json')).toBeNull();
    const { zp, load, dispose } = manager();
    try {
      await load('/boot');
      expect(zp.mode()).toBe('manifest');
      expect(zp.count()).toBeGreaterThan(trees.trees.length);
      await loadDriveData('/boot/drive.json');
      expect([...asked].sort()).toEqual(files);
    } finally {
      dispose();
    }
  });

  test('the trees come out the same with and without the early download', async () => {
    const count = async (root: string, before: () => void) => {
      serve({ 'drive.json': drive(), 'trees.json': trees });
      before();
      const { zp, load, dispose } = manager();
      await load(root);
      const planted = zp.count();
      dispose();
      return planted;
    };
    const late = await count('/late', () => {});
    expect(late).toBeGreaterThan(1);
    expect(await count('/early', () => startCityDownloads('/early', { trees: true }))).toBe(late);
  });

  test('trees are not requested when the look does not use them', async () => {
    const asked = serve({ 'drive.json': drive() });
    startCityDownloads('/plain', { trees: false });
    expect(asked).not.toContain('/plain/trees.json');
    expect(await takeEarlyJson('/plain/trees.json')).toBeNull();
  });

  test('an early file is given out once', async () => {
    serve({ 'drive.json': drive(), 'trees.json': trees });
    startCityDownloads('/single', { trees: true });
    expect(await takeEarlyJson('/single/trees.json')).toEqual(trees);
    expect(await takeEarlyJson('/single/trees.json')).toBeNull();
  });

  test('a failed early download only means the usual request', async () => {
    globalThis.fetch = (async () => {
      throw Error('offline');
    }) as unknown as typeof fetch;
    startCityDownloads('/late-net', { trees: true });
    await Bun.sleep(1);
    serve({ 'drive.json': drive(), 'trees.json': trees });
    const { zp, load, dispose } = manager();
    try {
      await load('/late-net');
      expect(zp.mode()).toBe('manifest');
      expect(zp.count()).toBeGreaterThan(trees.trees.length);
    } finally {
      dispose();
    }
  });
});

describe('yard trees', () => {
  test('without drive.json only the mapped trees stand', async () => {
    serve({ 'trees.json': trees });
    const { zp, load, dispose } = manager();
    try {
      await load('/bare');
      expect(zp.mode()).toBe('manifest');
      expect(zp.count()).toBe(1);
    } finally {
      dispose();
    }
  });

  test('a staged map reads its own copy and still needs its manifest', async () => {
    const asked = serve({ 'drive.json': drive(), 'trees.json': trees });
    await loadDriveData('/bake/drive.json');
    const staged = manager();
    const bare = manager();
    try {
      await staged.load('/bake', true);
      expect(staged.zp.count()).toBeGreaterThan(1);
      expect(asked.filter(url => url === '/bake/drive.json')).toHaveLength(2);
      serve({});
      await expect(bare.load('/bake', true)).rejects.toThrow('дерева');
    } finally {
      staged.dispose();
      bare.dispose();
    }
  });
});
