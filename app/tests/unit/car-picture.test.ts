import { expect, test } from 'bun:test';
import { instrumentSize } from '../../src/render/cars/cabin-instruments';
import { CAR_VERTEX_BYTES, PLAIN_TINT, WHEEL_SHIFT } from '../../src/render/cars/car-format';
import { sampledArea, picturePlace } from '../../src/render/cars/car-picture';
import { layoutSheet, MIP_RIM_PX, uploadSheet } from '../../src/render/cars/car-sheet';
import { PART_CLASS } from '../../src/traffic/car-parts';

function corners(...rows: [number, number, number][]) {
  const data = new Uint8Array(rows.length * CAR_VERTEX_BYTES);
  const view = new DataView(data.buffer);
  rows.forEach(([code, u, v], i) => {
    const at = i * CAR_VERTEX_BYTES;
    view.setUint16(at + 6, code, true);
    view.setUint16(at + 12, Math.round(u * 65535), true);
    view.setUint16(at + 14, Math.round(v * 65535), true);
  });
  return data;
}

test('the picture bounds include all sampled surfaces and skip separate atlases, untextured wheels and lights', () => {
  const { plate, panel, cloth, body, tyre, glass, rearLamp } = PART_CLASS;
  const vertices = corners(
    [body, 0.88, 0.4],
    [glass, 0.78, 0.62],
    [plate, 0, 0],
    [panel, 0, 0],
    [cloth, 1, 1],
    [PLAIN_TINT | rearLamp, 0, 0],
    [tyre | (1 << WHEEL_SHIFT), 0, 0],
  );
  const size = { width: 1024, height: 512 };
  const crop = sampledArea(vertices, size)!;
  const { x, y } = crop.source!;
  expect(x % MIP_RIM_PX).toBe(0);
  expect(y % MIP_RIM_PX).toBe(0);
  expect(x).toBeGreaterThan(660);
  expect(y).toBeGreaterThan(100);
  expect(0.78 * size.width - x).toBeGreaterThanOrEqual(64);
  expect(y + crop.height - 0.62 * size.height).toBeGreaterThanOrEqual(64);
  const layout = layoutSheet([crop], 1024);
  const cell = layout.cells[0]!;
  const [left, top, w, h] = picturePlace(cell, layout);
  expect((left + 0.88 * w) * layout.width).toBeCloseTo(cell.x + 0.88 * size.width - x);
  expect((top + 0.62 * h) * layout.height).toBeCloseTo(cell.y + 0.62 * size.height - y);
  expect(
    sampledArea(corners([body, 0, 0], [tyre | (1 << WHEEL_SHIFT), 1, 1]), size),
  ).toBeUndefined();
  expect(sampledArea(corners([plate, 0.5, 0.5]), size)).toBeUndefined();
});

test('both cropped offsets apply to the first upload and are cleared even if that upload fails', async () => {
  const area = { width: 256, height: 128, source: { width: 1024, height: 1024, x: 160, y: 352 } };
  const layout = layoutSheet([area], 256, 1024);
  const state = new Map<number, number>();
  const ignore = () => {};
  let offsets: number[] = [];
  let released = 0,
    deleted = 0;
  const gl = {
    UNPACK_SKIP_PIXELS: 1,
    UNPACK_SKIP_ROWS: 2,
    getExtension: () => null,
    createTexture: () => ({}),
    bindTexture: ignore,
    texStorage3D: ignore,
    texParameteri: ignore,
    deleteTexture: () => deleted++,
    pixelStorei: (k: number, v: number) => state.set(k, v),
    texSubImage3D() {
      offsets = [state.get(1)!, state.get(2)!];
      throw Error('interrupted');
    },
  } as unknown as WebGL2RenderingContext;
  const picture = {
    close() {
      released++;
    },
  } as ImageBitmap;
  await expect(
    uploadSheet(
      gl,
      work => work(),
      [picture],
      layout,
      0,
      async () => {},
    ),
  ).rejects.toThrow('interrupted');
  expect(offsets).toEqual([160, 352]);
  expect([released, deleted]).toEqual([1, 1]);
  expect([state.get(1), state.get(2)]).toEqual([0, 0]);
});

test('the six cabin panels retain a legible scale on phones and fit each car texture array', () => {
  for (const side of [512, 1024, 2080]) {
    const { width, height } = instrumentSize(side);
    expect(width).toBeLessThanOrEqual(side);
    expect(width / 3).toBeGreaterThanOrEqual(170);
    expect(height / 2).toBeGreaterThanOrEqual(72);
    expect(width / 3 / (height / 2)).toBeCloseTo(256 / 108, 1);
  }
});
