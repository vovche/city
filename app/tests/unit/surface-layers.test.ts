// The parts of the texture layers that need no GPU: formats, the run of blocks, the queue, order.
import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  arrayBytes,
  blockLevels,
  chooseFamily,
  levelsOf,
} from '../../src/render/city/blocks/block-formats';
import type { LayerArray, LayerPress, PressStep } from '../../src/render/city/blocks/layer-press';
import { meanError, testPicture } from '../../src/render/city/blocks/press-test';
import { createLayerQueue } from '../../src/render/city/layer-queue';
import { openLayerWorkshop } from '../../src/render/city/layer-workshop';
import { lookFloats } from '../../src/render/city/look-table';
import {
  layTownSurfaces,
  takeNext,
  type LaidSurface,
  type SurfaceManifest,
} from '../../src/render/city/surface-library';
import { GROUND_RULES } from '../../src/render/city/look-rules-ground';
import { WALL_RULES } from '../../src/render/city/look-rules-walls';
import kamianets from '../../public/assets/surfaces/kamianets/surfaces.json';
import manifest from '../../public/assets/surfaces/surfaces.json';
import { fakeGl } from './city-fake-gl';

const MB = 1024 * 1024;
const TOWN_BYTES = 6 * MB;
const SMALL_TOWN_BYTES = 3.5 * MB;
const FOLDER = join(import.meta.dir, '../../public/assets/surfaces');
const { surfaces, previewSide, smallSide } = manifest as unknown as SurfaceManifest;

const gpuWith = (...names: string[]): Pick<WebGL2RenderingContext, 'getExtension'> =>
  ({ getExtension: (name: string) => (names.includes(name) ? {} : null) }) as never;

describe('block formats', () => {
  test('desktops get BC, phones ETC, everything else plain pixels', () => {
    const bc = ['EXT_texture_compression_bptc', 'EXT_texture_compression_rgtc'];
    expect(chooseFamily(gpuWith(...bc, 'WEBGL_compressed_texture_etc'))).toBe('bc');
    expect(chooseFamily(gpuWith(bc[0]!, 'WEBGL_compressed_texture_etc'))).toBe('etc');
    expect(chooseFamily(gpuWith(bc[0]!))).toBe('plain');
  });
  test('a driver that refuses the press gets plain pixels', async () => {
    const gl = fakeGl({
      ...gpuWith('WEBGL_compressed_texture_etc'),
      getProgramParameter: () => false,
    });
    const warn = console.warn;
    console.warn = () => undefined;
    const workshop = await openLayerWorkshop(gl, work => work(), { colour: 512, pair: 512 });
    console.warn = warn;
    expect(workshop.family).toBe('plain');
    expect(workshop.sides).toEqual({ colour: 256, pair: 256 });
  });
  test('the levels of a layer lie one after the other, the small ones as one block each', () => {
    const levels = blockLevels(1024);
    expect(levels).toHaveLength(levelsOf(1024));
    levels.reduce((end, { first, blocks }) => {
      expect(first).toBe(end);
      return end + blocks * blocks;
    }, 0);
    expect(levels.slice(-3).map(({ side, blocks }) => [side, blocks])).toEqual([
      [4, 1],
      [2, 1],
      [1, 1],
    ]);
  });
  test('blocks take a quarter of plain pixels', () => {
    expect(arrayBytes('plain', 512, 32) / MB).toBeCloseTo(42.7, 1);
    expect(arrayBytes('bc', 1024, 32) / MB).toBeCloseTo(42.7, 1);
    expect(arrayBytes('etc', 512, 32) / MB).toBeCloseTo(10.7, 1);
  });
});

test('the test picture of the driver shows every mix-up of texels as an error', () => {
  const { data, side } = testPicture();
  const mixed = (from: (x: number, y: number) => [number, number]): Uint8Array =>
    data.map((_, i) => {
      const [x, y] = from((i >> 2) % side, Math.floor((i >> 2) / side));
      return data[(y * side + x) * 4 + (i % 4)]!;
    });
  expect(meanError(data, data, 4)).toBe(0);
  for (const channels of [2, 4]) {
    expect(
      meanError(
        mixed((x, y) => [y, x]),
        data,
        channels,
      ),
    ).toBeGreaterThan(12);
    expect(
      meanError(
        mixed((x, y) => [x, side - 1 - y]),
        data,
        channels,
      ),
    ).toBeGreaterThan(12);
    expect(meanError(new Uint8Array(data.length), data, channels)).toBeGreaterThan(12);
  }
});

describe('layer queue', () => {
  const array = {} as LayerArray;
  const picture = { data: new Uint8Array(4), side: 1 };

  function setUp(waits: number) {
    const log: string[] = [];
    const frames: (() => void)[] = [];
    const press = {
      ready: () => true,
      rest: () => void log.push('rest'),
      *press(_: LayerArray, layer: number): Generator<PressStep, void, void> {
        log.push(`upload ${layer}`);
        yield 'work';
        log.push(`encode ${layer}`);
        for (let i = 0; i < waits; i++) yield 'wait';
        log.push(`copy ${layer}`);
      },
    } as unknown as LayerPress;
    const queue = createLayerQueue(
      work => work(),
      press,
      work => void frames.push(work),
    );
    const frame = (): void => frames.shift()?.();
    return { log, frames, queue, frame };
  }

  test('the source belongs to one layer until its blocks are on their way', async () => {
    const { log, frames, queue, frame } = setUp(2);
    queue.hurry = false;
    const all = Promise.all([0, 1, 2].map(layer => queue.add(array, layer, picture)));
    let steps = 0;
    while (frames.length && steps++ < 50) {
      const before = log.length;
      frame();
      expect(log.length - before).toBeLessThanOrEqual(2);
    }
    await all;
    const uploads = log.filter(line => /upload|encode/.test(line));
    expect(uploads).toEqual([0, 1, 2].flatMap(layer => [`upload ${layer}`, `encode ${layer}`]));
    expect(queue.report.layers).toBe(3);
    expect(log.at(-1)).toBe('rest');
  });
  test('behind the loading screen one frame does many steps', () => {
    const { log, queue, frame } = setUp(1);
    void queue.add(array, 0, picture);
    void queue.add(array, 1, picture);
    frame();
    expect(log).toContain('copy 1');
  });
});

function checkPictures(folder: string, pictures: SurfaceManifest['surfaces']): void {
  expect(existsSync(join(folder, 'previews.webp'))).toBe(true);
  for (const { name, sizeM, mean, rough } of pictures) {
    for (const end of ['', '-small', '-r'])
      expect(existsSync(join(folder, `${name}${end}.webp`))).toBe(true);
    expect(sizeM).toBeGreaterThan(0.5);
    for (const v of [...mean, rough]) expect(v).toBeWithin(0.02, 1);
  }
}

describe('surface library', () => {
  test('surfaces in front of the player are loaded first', () => {
    const left = [0, 1, 2, 3];
    const asked = new Set([2, 3]);
    expect([1, 2, 3, 4, 5].map(() => takeNext(left, asked))).toEqual([2, 3, 0, 1, undefined]);
  });
  test('every surface has its pictures and believable numbers', () => {
    expect([previewSide, smallSide]).toEqual([64, 512]);
    checkPictures(FOLDER, surfaces);
  });
  test('the look rules name only surfaces that exist', () => {
    const known = new Set([...surfaces, ...kamianets.surfaces].map(({ name }) => name));
    for (const [, surface] of [...GROUND_RULES, ...WALL_RULES]) expect(known).toContain(surface);
  });
  test('a painted surface keeps the roughness of its scan', () => {
    const entry = { layer: 3, sizeM: 2, mean: [0.5, 0.5, 0.5] as const, rough: 0.4 };
    const sources = { surface: () => entry, picture: () => 0 };
    const look = { colour: [0.2, 0.2, 0.2], glow: [0, 0, 0] } as never as Parameters<
      typeof lookFloats
    >[0];
    expect(lookFloats({ ...look, name: 'plaster_smooth__ff0000' }, sources)[5]).toBe(0.4);
    expect(lookFloats({ ...look, name: 'road_major' }, sources)[5]).toBeCloseTo(0.538, 3);
  });
});

describe('surfaces of a town', () => {
  const common = ['road', 'stone', 'roof'].map((name): LaidSurface => ({
    name,
    root: 'common',
    sizeM: 2,
    mean: [0.5, 0.5, 0.5],
    rough: 0.6,
  }));

  test('a replacement keeps its layer and new surfaces follow in town order', () => {
    const replacement = { ...common[1]!, root: 'town' };
    const wall = { ...replacement, name: 'town_wall' };
    const door = { ...replacement, name: 'town_door' };
    const expected = [common[0]!, replacement, common[2]!, wall, door];
    expect(layTownSurfaces(common, [wall, replacement, door])).toEqual(expected);
  });

  test('an empty town set leaves the common layers alone', () => {
    expect(layTownSurfaces(common, [])).toEqual(common);
  });

  test('each town has compatible pictures, credits and fits both budgets', () => {
    for (const entry of readdirSync(FOLDER, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const folder = join(FOLDER, entry.name);
      const file = join(folder, 'surfaces.json');
      if (!existsSync(file)) continue;
      const town: SurfaceManifest = JSON.parse(readFileSync(file, 'utf8'));
      expect([town.previewSide, town.smallSide]).toEqual([previewSide, smallSide]);
      checkPictures(folder, town.surfaces);
      const credits = readFileSync(join(folder, 'CREDITS.txt'), 'utf8').split('\n');
      let full = 0;
      let small = 0;
      for (const { name } of town.surfaces) {
        expect(credits.some(line => line.startsWith(`${name}: `))).toBe(true);
        const relief = statSync(join(folder, `${name}-r.webp`)).size;
        full += statSync(join(folder, `${name}.webp`)).size + relief;
        small += statSync(join(folder, `${name}-small.webp`)).size + relief;
      }
      expect(full).toBeLessThanOrEqual(TOWN_BYTES);
      expect(small).toBeLessThanOrEqual(SMALL_TOWN_BYTES);
    }
  });
});
