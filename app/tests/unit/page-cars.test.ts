import { describe, expect, test } from 'bun:test';
import {
  CAR_VERTEX_BYTES,
  classOfByte,
  MODEL_ROWS,
  MODEL_TEXEL,
  ROW_FLOATS,
} from '../../src/render/cars/car-format';
import { chooseLevel, levelStart, nextDetail } from '../../src/render/cars/car-levels';
import { packCar } from '../../src/render/cars/car-pack';
import { createCarRows, pushRow, ROW_COUNT } from '../../src/render/cars/car-rows';
import { layoutSheet, sheetBytes, uploadSheet } from '../../src/render/cars/car-sheet';
import { createStandingCars, placeKey } from '../../src/render/cars/car-standing';
import { CAR_FLOATS, DENT_OFFSET, LOOK_OFFSET } from '../../src/traffic/car-instances';
import { PART_CLASS } from '../../src/traffic/car-parts';

const size = { length: 4, width: 1.6, height: 1.4 };
const byteOf = (part: number): number => {
  for (let byte = 0; byte < 256; byte++) if (classOfByte(byte) === part) return byte;
  throw new Error(`no byte for ${part}`);
};

/** One triangle per part, two metres before or behind the middle of the car. */
function model(parts: readonly (keyof typeof PART_CLASS)[]) {
  const n = parts.length * 3;
  const colours = new Uint8Array(n * 4).fill(200);
  const positions = new Float32Array(n * 3);
  parts.forEach((part, i) => {
    for (let k = 0; k < 3; k++) {
      colours[(i * 3 + k) * 4 + 3] = byteOf(PART_CLASS[part]);
      positions.set(
        [0.5 + 0.1 * (k & 1), 0.6 + 0.1 * (k >> 1), i % 2 ? 1.9 : -1.9],
        (i * 3 + k) * 3,
      );
    }
  });
  const normals = new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0));
  const indices = Uint32Array.from({ length: n }, (_, i) => i);
  return { positions, normals, uvs: null, colours, wheels: null, indices };
}
const pack = (...levels: ReturnType<typeof model>[]) =>
  packCar(levels, { id: 'm', size, wheelRadius: () => 0.3 });

describe('packing a car', () => {
  test('keeps levels consecutive in the index buffer while sharing exact vertices', () => {
    const { levels, vertices, indices } = pack(model(['body', 'glass', 'trim']), model(['body']));
    expect(levels).toEqual([
      { first: 0, count: 9, solid: 6, interior: false },
      { first: 9, count: 3, solid: 3, interior: false },
    ]);
    expect(vertices.byteLength).toBe(9 * CAR_VERTEX_BYTES);
    expect([...indices.slice(9)]).toEqual([0, 1, 2]);
  });

  test('draws the windows of a model with an inside last', () => {
    const { levels, indices } = pack(model(['glass', 'body', 'interior']));
    expect(levels[0]).toEqual({ first: 0, count: 9, solid: 6, interior: true });
    expect([...indices.slice(6)]).toEqual([0, 1, 2]);
  });

  test('finds the lamps, and guesses them where there are none', () => {
    const lamps = pack(model(['frontLamp', 'rearLamp'])).row;
    expect(lamps[MODEL_TEXEL.frontLamp * 4 + 2]).toBeCloseTo(-1.9);
    expect(lamps[MODEL_TEXEL.rearLamp * 4 + 2]).toBeCloseTo(1.9);
    expect(pack(model(['body'])).row[MODEL_TEXEL.rearLamp * 4 + 2]).toBeCloseTo(2, 1);
  });
});

describe('levels of detail', () => {
  const starts = [15_000, 5_000, 1_500, 80].map(levelStart);
  const at = (distance: number) => chooseLevel(starts, distance, { level: 0, next: 0 });

  test('get coarser with the distance and mix at every change', () => {
    expect(at(1)).toEqual({ level: 0, next: 0 });
    expect(at(starts[1]!).next).toBeCloseTo(0.5);
    expect(at(starts[2]! * 1.06).level).toBe(2);
    expect(at(1e4)).toEqual({ level: 3, next: 0 });
  });

  test('give way to a budget and come back', () => {
    let detail = 1;
    const drawn = (): number => 200_000 * detail * detail;
    for (let frame = 0; frame < 200; frame++) detail = nextDetail(detail, drawn(), 100_000);
    expect(drawn()).toBeLessThanOrEqual(100_000);
    expect(drawn()).toBeGreaterThan(80_000);
    for (let frame = 0; frame < 300; frame++) detail = nextDetail(detail, 0, 100_000);
    expect(detail).toBe(1);
  });
});

describe('rows of the frame', () => {
  test('hold a car relative to the eye, in the section it was pushed to', () => {
    const rows = createCarRows();
    const { fading } = rows.sections;
    const car = new Float32Array(CAR_FLOATS);
    car.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1000, 20, 500, 1]);
    car.set([1, 2, 3, 4], LOOK_OFFSET);
    car.set([2, 1, 0.5, 7], DENT_OFFSET);
    const extra = { note: 0.5, model: 3, driver: true, sx: 2, sy: 1, sz: 1 };
    expect(pushRow(rows, fading, car, 0, null, [990, 18, 480], extra)).toBe(0);
    const row = rows.data.subarray(fading.first * ROW_FLOATS);
    expect([row[0], row[3], row[7], row[11]]).toEqual([2, 10, 2, 20]);
    // The place of the blow in the car is the same whatever the model is stretched by.
    expect(row[16]! * extra.sx).toBe(2);
    expect([...row.subarray(24, 27)]).toEqual([7, 1, 3]);
  });

  test('never leave the texture', () => {
    const rows = createCarRows();
    const extra = { note: 1, model: 0, driver: false, sx: 1, sy: 1, sz: 1 };
    const car = new Float32Array(CAR_FLOATS);
    let end = MODEL_ROWS;
    for (const section of Object.values(rows.sections)) {
      expect(section.first).toBe(end);
      end += section.capacity;
      for (let i = 0; i < section.capacity; i++) pushRow(rows, section, car, 0, null, car, extra);
      expect(pushRow(rows, section, car, 0, null, car, extra)).toBe(-1);
    }
    expect(end).toBe(ROW_COUNT);
  });
});

test('pictures of cars share layers without touching', () => {
  const sizes = [
    { width: 1024, height: 1024 },
    { width: 456, height: 64 },
    { width: 512, height: 576 },
    { width: 456, height: 64 },
  ];
  const { cells, layers } = layoutSheet(sizes, 1024);
  expect(layers).toBe(2);
  cells.forEach((a, i) => {
    expect(a).toMatchObject(sizes[i]!);
    expect(a.x + a.width <= 1024 && a.y + a.height <= 1024).toBe(true);
    for (const b of cells.slice(i + 1)) {
      const apart = a.layer !== b.layer || a.x + a.width < b.x || b.x + b.width < a.x;
      expect(apart || a.y + a.height < b.y || b.y + b.height < a.y).toBe(true);
    }
  });
});

describe('cars in the sun map', () => {
  const [here, there] = [placeKey(780, 772), placeKey(784, 772)];

  test('ask for the map when a car comes to rest, not while it slides', () => {
    const cars = createStandingCars();
    const frame = (...keys: number[]): boolean => {
      cars.begin();
      for (const key of keys) cars.see(key, true);
      return cars.end(1);
    };
    expect(frame(here)).toBe(false);
    expect(frame(here)).toBe(true);
    cars.clearCast();
    cars.cast(here);
    expect(frame(here)).toBe(false);
    // Pushed away: the map forgets it once, then waits until it lies still.
    expect(frame(1)).toBe(true);
    cars.clearCast();
    expect(frame(2)).toBe(false);
    expect(frame(there)).toBe(false);
    expect(frame(there)).toBe(true);
    // The map was drawn and has no room for it: no use in asking for ever.
    cars.clearCast();
    expect(frame(there)).toBe(false);
  });
});

test('two full-width half sheets share a layer, including the mipmap gutters', () => {
  const sizes = [
    { width: 1024, height: 512 },
    { width: 1024, height: 512 },
  ];
  const short = layoutSheet(sizes, 1024, 4096);
  expect(short.layers * short.height).toBe(1024);
  sizes.push({ width: 1024, height: 1024 });
  const layout = layoutSheet(sizes, 1024, 4096);
  expect(layout.layers).toBe(2);
  expect(layout.height).toBe(1056);
  expect(layout.cells[1]).toMatchObject({ x: 0, y: 544, width: 1024, height: 512 });
  const capped = layoutSheet(sizes, 1024, 1024);
  expect(capped.layers).toBe(3);
  expect(sheetBytes(layout)).toBeLessThan(sheetBytes(capped));
});

test('the car texture array respects the GPU cap and retains a full coarsest texel on each side', () => {
  const sizes = Array.from({ length: 41 }, (_, i) => ({
    width: 33 + ((i * 73) % 478),
    height: 41 + ((i * 53) % 460),
  }));
  const side = 512;
  const layout = layoutSheet(sizes, side, 2048);
  expect(layout.height).toBeLessThanOrEqual(2048);
  expect(layout.height % 16).toBe(0);
  layout.cells.forEach((a, i) => {
    expect(a).toMatchObject(sizes[i]!);
    expect((a.x % 16) + (a.y % 16)).toBe(0);
    expect(a.x + a.width <= side && a.y + a.height <= layout.height).toBe(true);
    for (const b of layout.cells.slice(i + 1)) {
      const apart = a.layer !== b.layer || a.x + a.width + 32 <= b.x || b.x + b.width + 32 <= a.x;
      expect(apart || a.y + a.height + 32 <= b.y || b.y + b.height + 32 <= a.y).toBe(true);
    }
  });
});

test('upload each picture once and copy only narrow rims without leaking WebGL offsets', async () => {
  const sizes = [
    { width: 1056, height: 1024 },
    ...Array.from({ length: 4 }, () => ({ width: 512, height: 512 })),
  ];
  const layout = layoutSheet(sizes, 1056, 2048);
  let pixels = 0,
    closed = 0;
  const unpack = new Map<number, number>();
  const ignore = () => {};
  const gl = {
    UNPACK_SKIP_PIXELS: 1,
    UNPACK_SKIP_ROWS: 2,
    getExtension: () => null,
    createTexture: () => ({}),
    bindTexture: ignore,
    texStorage3D: ignore,
    texParameteri: ignore,
    generateMipmap: ignore,
    pixelStorei: (key: number, value: number) => unpack.set(key, value),
    texSubImage3D(...args: number[]) {
      pixels += args[5]! * args[6]!;
    },
  } as unknown as WebGL2RenderingContext;
  const pictures = sizes.map(
    size => ({ ...size, close: () => closed++ }) as unknown as ImageBitmap,
  );
  await uploadSheet(
    gl,
    work => work(),
    pictures,
    layout,
    0,
    async () => {
      expect(unpack.get(gl.UNPACK_SKIP_PIXELS) ?? 0).toBe(0);
      expect(unpack.get(gl.UNPACK_SKIP_ROWS) ?? 0).toBe(0);
    },
  );
  expect(closed).toBe(sizes.length);
  const contents = sizes.reduce((n, size) => n + size.width * size.height, 0);
  expect(pixels).toBeGreaterThan(contents);
  expect(pixels).toBeLessThan(contents * 1.1);
});

test.each([
  [2080, 4, 4],
  [2080, 16, 8],
  [1024, 16, 0],
])('a %i px car sheet uses the cached anisotropy limit of %i', async (width, limit, expected) => {
  const ignore = () => {};
  const applied: number[] = [];
  const gl = {
    createTexture: () => ({}),
    bindTexture: ignore,
    texStorage3D: ignore,
    texParameteri: ignore,
    generateMipmap: ignore,
    getExtension: (name: string) =>
      name === 'EXT_texture_filter_anisotropic' ? { TEXTURE_MAX_ANISOTROPY_EXT: 1 } : null,
    texParameterf: (_target: number, key: number, value: number) => {
      expect(key).toBe(1);
      applied.push(value);
    },
  } as unknown as WebGL2RenderingContext;
  await uploadSheet(
    gl,
    work => work(),
    [],
    layoutSheet([], width),
    limit,
    async () => {},
  );
  expect(applied).toEqual(expected ? [expected] : []);
});
