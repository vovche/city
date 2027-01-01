import { afterEach, describe, expect, test } from 'bun:test';
import { loadDriveSurface } from '../../src/drive/drive';
import { loadDriveData } from '../../src/drive/drive-data';
import { readHeights } from '../../src/drive/terrain-file';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const N = 3;
const HEIGHTS = [
  [83.43, 83.35, 83.25, -4.09],
  [0, 141.06, 327.67, -327.68],
  [-0.01, 0.01, 12.5, 12.55],
  [7, 7, 7, 300.1],
];
const drive = (terrain: object) => ({
  spawn: { x: 0, z: 0, yaw: 0 },
  buildings: [],
  terrain: { x0: -10, z0: -10, cell: 5, n: N, ...terrain },
});

/** heights.bin before gzip, as terrain-file.ts describes it. */
function pack(rows: readonly number[][]): Uint8Array<ArrayBuffer> {
  const count = rows.length ** 2;
  const file = new Uint8Array(8 + count * 2);
  const view = new DataView(file.buffer);
  view.setUint32(0, 0x31544748, true);
  view.setUint32(4, rows.length, true);
  const cm = (j: number, i: number): number => Math.round((rows[j]?.[i] ?? 0) * 100);
  for (let k = 0; k < count; k++) {
    const [j, i] = [Math.floor(k / rows.length), k % rows.length];
    const step = cm(j, i) - cm(j, i - 1) - cm(j - 1, i) + cm(j - 1, i - 1);
    file[8 + k] = step;
    file[8 + count + k] = step >> 8;
  }
  return file;
}

function serve(files: Record<string, unknown>): string[] {
  const asked: string[] = [];
  globalThis.fetch = (async (url: string) => {
    asked.push(url);
    const file = files[url];
    if (file instanceof Uint8Array) return new Response(file as Uint8Array<ArrayBuffer>);
    return file ? Response.json(file) : new Response(null, { status: 404 });
  }) as unknown as typeof fetch;
  return asked;
}

describe('heights of the ground', () => {
  test('come out of their own file as the same numbers', async () => {
    const asked = serve({
      '/new/drive.json': drive({ file: 'heights.bin?v=1' }),
      '/new/heights.bin?v=1': Bun.gzipSync(pack(HEIGHTS)),
    });
    const whole = drive({ heights: HEIGHTS });
    expect(await loadDriveData('/new/drive.json')).toEqual(whole);
    expect(asked).toEqual(['/new/drive.json', '/new/heights.bin?v=1']);
    expect((await loadDriveSurface('/new/drive.json')).terrain.heights).toEqual(HEIGHTS);
  });

  test('inside drive.json are read as before, without another request', async () => {
    const asked = serve({ '/old/drive.json': drive({ heights: HEIGHTS }) });
    expect(await loadDriveData('/old/drive.json')).toEqual(drive({ heights: HEIGHTS }));
    expect((await loadDriveSurface('/old/drive.json')).terrain.heights).toEqual(HEIGHTS);
    expect(asked).toEqual(['/old/drive.json', '/old/drive.json']);
  });

  test('a missing file or one of another map is an error, and the next caller tries again', async () => {
    const broken = drive({ file: 'heights.bin' });
    serve({ '/bad/drive.json': broken });
    await expect(loadDriveData('/bad/drive.json')).rejects.toThrow('heights.bin: HTTP 404');
    serve({ '/bad/drive.json': broken, '/bad/heights.bin': Bun.gzipSync(pack(HEIGHTS)) });
    expect(await loadDriveData('/bad/drive.json')).toEqual(drive({ heights: HEIGHTS }));
    expect(() => readHeights(pack(HEIGHTS).buffer, N + 1)).toThrow('not the grid of this map');
  });
});
