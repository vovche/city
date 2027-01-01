import { describe, expect, test } from 'bun:test';
import { createBufferPool, roomFor } from '../../src/render/city/buffer-pool';
import { createMemoryLedger, textureBytes } from '../../src/render/city/memory-ledger';
import type { CityPage } from '../../src/render/city/page-format';
import { packPage } from '../../src/render/city/page-pack';
import { createPageStore } from '../../src/render/city/page-store';
import { planThings } from '../../src/render/city/page-things';
import { createUploadQueue } from '../../src/render/city/upload-queue';
import { fakeGl } from './city-fake-gl';
import { BOUNDS, inventedTile } from './city-page-fixture';

const KB = 1024;
const raw = <T>(work: () => T): T => work();

/** Counts the bytes that go to the GPU and the buffers that live there. */
function counting() {
  const log = { sent: 0, slices: [] as number[], made: 0, alive: 0 };
  const gl = fakeGl({
    createBuffer: () => (log.made++, log.alive++, { made: log.made }),
    deleteBuffer: () => void log.alive--,
    bufferSubData: (_: number, at: number, __: Uint8Array, from: number, length: number) => {
      expect(at).toBe(from);
      log.sent += length;
      log.slices.push(length);
    },
  });
  return { gl, log };
}

describe('buffer pool', () => {
  test('rooms waste a quarter at most and repeat', () => {
    for (let bytes = 64 * KB; bytes < 9e6; bytes *= 1.13) {
      const room = roomFor(Math.floor(bytes));
      expect(room).toBeGreaterThanOrEqual(Math.floor(bytes));
      expect(room).toBeLessThanOrEqual(Math.max(64 * KB, bytes * 1.26));
      expect(roomFor(room)).toBe(room);
    }
  });
  test('a freed buffer rests, then is used again, for the same kind only', () => {
    const { gl, log } = counting();
    const pool = createBufferPool(gl, 10e6);
    const first = pool.take('vertices', 500 * KB);
    pool.give(first);
    expect(pool.take('vertices', 500 * KB)).not.toBe(first);
    for (let i = 0; i < 5; i++) pool.nextFrame();
    expect(pool.take('indices', 500 * KB)).not.toBe(first);
    expect(pool.take('vertices', 490 * KB)).toBe(first);
    expect(log.made).toBe(3);
  });
  test('keeps no more than allowed', () => {
    const { gl, log } = counting();
    const pool = createBufferPool(gl, 1.5e6);
    for (const item of [1, 2, 3].map(() => pool.take('vertices', 1e6))) pool.give(item);
    expect(pool.spareBytes()).toBeLessThanOrEqual(1.5e6);
    expect(log.alive).toBe(1);
    pool.dispose();
    expect(log.alive).toBe(0);
  });
});

describe('upload queue', () => {
  test('a big buffer goes in slices, one frame each', async () => {
    const { gl, log } = counting();
    const queue = createUploadQueue(gl, createBufferPool(gl, 0), raw, 256 * KB);
    const coming = queue.buffer('vertices', new ArrayBuffer(1000 * KB));
    let frames = 0;
    while (queue.waiting()) {
      const before = log.sent;
      queue.step();
      frames++;
      expect(log.sent - before).toBeLessThanOrEqual(256 * KB);
    }
    expect(frames).toBe(4);
    expect(log.sent).toBe(1000 * KB);
    expect((await coming)!.room).toBeGreaterThanOrEqual(1000 * KB);
    queue.dispose();
  });
  test('what nobody wants any more stops and gives its buffer back', async () => {
    const { gl, log } = counting();
    const pool = createBufferPool(gl, 10e6);
    const queue = createUploadQueue(gl, pool, raw, 100 * KB);
    let wanted = true;
    const coming = queue.buffer('vertices', new ArrayBuffer(1000 * KB), () => wanted);
    queue.step();
    wanted = false;
    queue.step();
    expect(await coming).toBeNull();
    expect(log.sent).toBe(100 * KB);
    expect(pool.spareBytes()).toBeGreaterThan(0);
  });
  test('goes on without a render loop', async () => {
    const { gl } = counting();
    const queue = createUploadQueue(gl, createBufferPool(gl, 0), raw, 1e6);
    expect(await queue.buffer('indices', new ArrayBuffer(100))).not.toBeNull();
  });
  test('graphics loss stops idle tile uploads and settles partial and late buffers', async () => {
    const { gl, log } = counting();
    const lost = new AbortController();
    const pool = createBufferPool(gl, 10 * KB);
    const queue = createUploadQueue(gl, pool, raw, 4, lost.signal);
    const first = queue.buffer('vertices', new ArrayBuffer(17));
    const second = queue.buffer('indices', new ArrayBuffer(9));
    queue.step();
    expect(log.sent).toBe(4);
    lost.abort();
    queue.step();
    expect(queue.waiting()).toBe(0);
    expect(await Promise.all([first, second])).toEqual([null, null]);
    expect(await queue.buffer('vertices', new ArrayBuffer(4))).toBeNull();
    expect(log.sent).toBe(4);
    expect(log.made).toBe(2);
    expect(pool.spareBytes()).toBe(0);
    queue.dispose();
  });
  test('a completed slice cannot hand back a buffer from a lost context', async () => {
    const { gl, log } = counting();
    const lost = new AbortController();
    const pool = createBufferPool(gl, 0);
    const queue = createUploadQueue(gl, pool, raw, 100, lost.signal);
    const sent = queue.buffer('vertices', new ArrayBuffer(27));
    queue.step();
    lost.abort();
    expect(log.sent).toBe(27);
    expect(await sent).toBeNull();
    const tooLate = createUploadQueue(gl, pool, raw, 100, lost.signal);
    expect(await tooLate.buffer('vertices', new ArrayBuffer(27))).toBeNull();
    expect(log.made).toBe(1);
  });
  test('closing answers everybody', async () => {
    const { gl } = counting();
    const queue = createUploadQueue(gl, createBufferPool(gl, 0), raw, 1);
    const coming = queue.buffer('indices', new ArrayBuffer(100));
    queue.dispose();
    expect(await coming).toBeNull();
    expect(await queue.buffer('indices', new ArrayBuffer(100))).toBeNull();
  });
});

describe('page store', () => {
  const source = inventedTile();
  const page = (variant: CityPage['variant']): CityPage =>
    packPage(source, planThings(source.parts), { id: 'a', variant, bounds: BOUNDS });
  function store() {
    const { gl, log } = counting();
    const pool = createBufferPool(gl, 0);
    const uploads = createUploadQueue(gl, pool, raw, 1000);
    const boxes: number[][] = [];
    const looks = { add: (): number => 0, remove: () => undefined };
    const pages = createPageStore(gl, {
      looks: looks as never,
      pool,
      uploads,
      raw,
      onChange: box => void boxes.push(Array.from(box)),
    });
    const settle = async (): Promise<void> => {
      while (uploads.waiting()) uploads.step();
      await new Promise(done => setTimeout(done));
    };
    return { log, pages, uploads, boxes, looks, settle };
  }

  test('the old variant stays until the new one is complete', async () => {
    const { log, pages, uploads, settle } = store();
    const first = pages.put(page('far'));
    await settle();
    expect(await first).toBe(true);
    let shownWith: string | undefined;
    const second = pages.put(page('near'), undefined, () => {
      shownWith = pages.shown.get('a')!.variant;
    });
    uploads.step();
    expect(pages.shown.get('a')!.variant).toBe('far');
    expect(pages.bytes()).toBeGreaterThan(pages.shown.get('a')!.bytes);
    await settle();
    expect(await second).toBe(true);
    expect(shownWith).toBe('near');
    expect(log.alive).toBe(2);
    pages.remove('a');
    expect(log.alive).toBe(0);
    expect(pages.bytes()).toBe(0);
  });

  test('an unwanted page never shows', async () => {
    const { pages, settle, boxes } = store();
    const coming = pages.put(page('near'), () => false);
    await settle();
    expect(await coming).toBe(false);
    expect(pages.shown.size).toBe(0);
    expect(boxes).toEqual([]);
  });

  test('a page the table of looks has no room for gives its buffers back', async () => {
    const { log, pages, settle, looks } = store();
    looks.add = () => {
      throw new Error('The table of looks is full');
    };
    for (let i = 0; i < 3; i++) {
      const coming = pages.put(page('near')).catch(String);
      await settle();
      expect(await coming).toContain('full');
    }
    expect(log.alive).toBe(0);
    expect(pages.shown.size).toBe(0);
    expect(pages.bytes()).toBe(0);
  });

  test('tells where the picture changed', async () => {
    const { pages, settle, boxes } = store();
    void pages.put(page('near'));
    await settle();
    expect(boxes).toEqual([[BOUNDS[0], -Infinity, BOUNDS[1], BOUNDS[2], Infinity, BOUNDS[3]]]);
  });
});

test('the ledger lists owners, the largest first', () => {
  const ledger = createMemoryLedger();
  let pages = 5;
  ledger.add('pages', 'tiles', () => pages);
  const leave = ledger.add('maps', 'light', () => 9);
  expect(ledger.rows().map(({ name }) => name)).toEqual(['light', 'tiles']);
  pages = 20;
  expect(ledger.total()).toBe(29);
  leave();
  expect(ledger.total()).toBe(20);
  expect(textureBytes(1024, { layers: 2, perPixel: 1, mips: false })).toBe(2 * 1024 * 1024);
});
