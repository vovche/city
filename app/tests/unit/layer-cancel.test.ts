import { expect, spyOn, test } from 'bun:test';
import { createLayerPress } from '../../src/render/city/blocks/layer-press';
import { testPicture } from '../../src/render/city/blocks/press-test';
import { createLayerQueue } from '../../src/render/city/layer-queue';
import { openLayerWorkshop } from '../../src/render/city/layer-workshop';
import { createPictureLayers } from '../../src/render/city/picture-layers';
import { loadSurfaces } from '../../src/render/city/surface-library';
import { fakeGl } from './city-fake-gl';

function fixture() {
  const lost = new AbortController();
  const frames: (() => void)[] = [];
  const counts = { fences: 0, polls: 0, copies: 0, closed: 0 };
  const gl = fakeGl({
    fenceSync() {
      counts.fences++;
      return {};
    },
    getSyncParameter() {
      counts.polls++;
      return lost.signal.aborted ? null : gl.UNSIGNALED;
    },
    compressedTexSubImage3D: () => counts.copies++,
  });
  const press = createLayerPress(gl, 'etc');
  const array = press.createArray('colour', 64, 4);
  const queue = createLayerQueue(
    work => work(),
    press,
    frame => frames.push(frame),
    lost.signal,
  );
  queue.hurry = false;
  function add(layer: number, side = 64) {
    const data = { close: () => counts.closed++ } as unknown as ImageBitmap;
    return queue.add(array, layer, { data, side });
  }
  return { lost, frames, counts, queue, add };
}

test('loss and restoration between frames retire all three fences without querying old handles', async () => {
  const { lost, frames, counts, queue, add } = fixture();
  const pending = [add(0), add(1), add(2), add(3)];
  for (let i = 0; i < 3; i++) frames.shift()!();
  expect(counts.fences).toBe(3);
  const before = counts.polls;
  lost.abort();
  frames.shift()!();
  expect(counts.polls).toBe(before);
  expect(frames).toHaveLength(0);
  expect(counts.copies).toBe(0);
  expect(queue.report.layers).toBe(0);
  await Promise.all(pending);
  expect(counts.closed).toBe(4);
});

test('loss closes the bitmap between upload slices and a late decoder reply without new work', async () => {
  const { lost, frames, counts, queue, add } = fixture();
  const first = add(0, 1024);
  frames.shift()!();
  expect(counts.closed).toBe(0);
  lost.abort();
  const late = add(1);
  frames.shift()!();
  expect(frames).toHaveLength(0);
  await Promise.all([first, late]);
  queue.dispose();
  expect(counts).toEqual({ fences: 0, polls: 0, copies: 0, closed: 2 });
});

test('loss during the compression check stops the next probe and skips plain fallback', async () => {
  const lost = new AbortController();
  const picture = testPicture();
  let polls = 0;
  let presses = 0;
  const gl = fakeGl({
    getExtension: (name: string) => (name === 'WEBGL_compressed_texture_etc' ? {} : null),
    fenceSync: () => ({}),
    getSyncParameter() {
      polls++;
      return gl.SIGNALED;
    },
    createVertexArray: () => ({ id: ++presses }),
    readPixels(...args: unknown[]) {
      const out = args.at(-1);
      if (out instanceof Uint8Array) out.set(picture.data);
    },
  });
  const opening = openLayerWorkshop(
    gl,
    work => work(),
    { colour: 64, pair: 64 },
    false,
    lost.signal,
  );
  lost.abort();
  const workshop = await opening;
  expect(polls).toBe(0);
  expect(presses).toBe(1);
  expect(workshop.queue.closed).toBe(true);
  workshop.dispose();
});

test('cancelled textures never replace the previews or request sharper pictures', async () => {
  const { queue, lost } = fixture();
  const gl = fakeGl();
  const raw = <T>(work: () => T) => work();
  const sides = { colour: 64, pair: 64 };
  const workshop = await openLayerWorkshop(gl, raw, sides, true, lost.signal);
  const opening = Promise.resolve({ ...workshop, queue });
  let decoded = 0;
  const decoder = {
    async decode() {
      decoded++;
      return [{ colours: new Uint8Array(4), reliefs: new Uint8Array(4) }];
    },
    dispose() {},
  };
  const brick = { name: 'brick', sizeM: 1, mean: [1, 0, 0], rough: 1 };
  const manifest = { surfaces: [brick], previewSide: 1, smallSide: 1 };
  const stub = spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(manifest));
  try {
    const pictures = createPictureLayers(gl, raw, '', decoder, opening, () => {});
    pictures.layerOf('sign.webp');
    const surfaces = await loadSurfaces(gl, raw, decoder, opening, sides, () => {});
    const { texture } = pictures;
    const { colours, reliefs } = surfaces;
    lost.abort();
    await surfaces.sharpen();
    expect(pictures.texture).toBe(texture);
    expect(surfaces.colours).toBe(colours);
    expect(surfaces.reliefs).toBe(reliefs);
    expect(decoded).toBe(1);
  } finally {
    stub.mockRestore();
  }
});
