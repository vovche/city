import { afterEach, beforeEach, expect, test } from 'bun:test';
import type { DecodeReply, DecodeRequest } from '../../src/render/city/surface-worker';

const globals = globalThis as Record<string, unknown>;
const previous = globals.onmessage;
await import('../../src/render/city/surface-worker');
const receive = globals.onmessage as (event: { data: DecodeRequest }) => Promise<void>;
globals.onmessage = previous;
const saved = ['ImageBitmap', 'OffscreenCanvas', 'fetch', 'createImageBitmap', 'postMessage'].map(
  key => [key, globals[key]] as const,
);
const pictures: Bitmap[] = [];
const canvases: Canvas[] = [];
let reply: DecodeReply;
let transfer: unknown[];
let failRead: boolean;

class Bitmap {
  width = 1;
  height = 3;
  closed = 0;
  constructor() {
    pictures.push(this);
  }
  close() {
    this.closed++;
  }
}

class Canvas {
  constructor(
    public width: number,
    public height: number,
  ) {
    canvases.push(this);
  }
  private value = 0;
  getContext() {
    return this;
  }
  clearRect() {
    this.value = 0;
  }
  drawImage(from: Bitmap, x: number, y: number) {
    if (from.closed || this.value) throw Error('Closed source or uncleared scratch pixels');
    this.value = 1 + x + y * 4 + pictures.indexOf(from) * 10;
  }
  getImageData(_x: number, _y: number, width: number, height: number) {
    if (failRead) throw Error('Read failed');
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) data.fill(this.value + i * 4, i * 4, i * 4 + 4);
    return { data };
  }
}

beforeEach(() => {
  pictures.length = canvases.length = 0;
  failRead = false;
  globals.ImageBitmap = Bitmap;
  globals.OffscreenCanvas = Canvas;
  globals.fetch = async (url: string) =>
    new Response('', { status: url === 'missing' ? 404 : 200 });
  globals.createImageBitmap = async () => new Bitmap();
  globals.postMessage = (data: DecodeReply, buffers: unknown[]) => {
    reply = data;
    transfer = buffers;
  };
});

afterEach(() => {
  for (const [key, value] of saved)
    if (value === undefined) delete globals[key];
    else globals[key] = value;
});

const surface = {
  id: 1,
  kind: 'surface',
  side: 1,
  reliefSide: 1,
  colours: 'colour',
  relief: 'relief',
} as const;
const previews = { id: 2, kind: 'previews', side: 1, count: 2, colours: 'previews' } as const;

test('a surface keeps the colour, pores and normal channels after both sources close', async () => {
  await receive({ data: surface });
  expect(reply).toEqual({
    id: 1,
    layers: [{ colours: Uint8Array.of(1, 1, 1, 19), reliefs: Uint8Array.of(11, 15, 11, 11) }],
  });
  expect(pictures.map(p => p.closed)).toEqual([1, 1]);
  expect(canvases.map(c => c.width)).toEqual([0]);
  expect(transfer).toHaveLength(2);
});

test('one preview sheet supplies independent rows and releases its scratch pixels', async () => {
  await receive({ data: previews });
  expect(reply).toEqual({
    id: 2,
    layers: [
      { colours: Uint8Array.of(1, 1, 1, 4), reliefs: Uint8Array.of(2, 3, 2, 2) },
      { colours: Uint8Array.of(5, 5, 5, 8), reliefs: Uint8Array.of(6, 7, 6, 6) },
    ],
  });
  expect(pictures.map(p => p.closed)).toEqual([1]);
  expect(canvases.map(c => c.width)).toEqual([0]);
  expect(transfer).toHaveLength(4);
});

test('a missing relief still closes the colour picture', async () => {
  await receive({ data: { ...surface, relief: 'missing' } });
  expect(reply).toEqual({ id: 1, error: 'Error: 404 missing' });
  expect(pictures.map(p => p.closed)).toEqual([1]);
  expect(canvases).toHaveLength(0);
});

test('refused canvas access does not keep either decoded picture', async () => {
  globals.OffscreenCanvas = class extends Canvas {
    override getContext(): never {
      throw Error('Canvas refused');
    }
  };
  await receive({ data: surface });
  expect(reply).toEqual({ id: 1, error: 'Error: Canvas refused' });
  expect(pictures.map(p => p.closed)).toEqual([1, 1]);
  expect(canvases.map(c => c.width)).toEqual([0]);
});

for (const data of [surface, previews]) {
  test(
    data.kind + ' read failure releases every temporary resource and reports the error',
    async () => {
      failRead = true;
      await receive({ data });
      expect(reply).toEqual({ id: data.id, error: 'Error: Read failed' });
      expect(pictures.map(p => p.closed)).toEqual(data === surface ? [1, 1] : [1]);
      expect(canvases.map(c => c.width)).toEqual([0]);
    },
  );
}

test('a picture transferred for direct upload stays open', async () => {
  await receive({ data: { id: 3, kind: 'picture', colours: 'picture', side: 1 } });
  expect(reply.id).toBe(3);
  if ('error' in reply) throw new Error(reply.error);
  expect(reply.layers).toHaveLength(1);
  expect(transfer[0]).toBe(reply.layers[0]!.colours);
  expect(transfer[0]).toBe(pictures[0]);
  expect(pictures.map(p => p.closed)).toEqual([0]);
  expect(canvases).toHaveLength(0);
});

test('a failed transfer leaves the picture in the worker for cleanup', async () => {
  globals.postMessage = (data: DecodeReply) => {
    if ('layers' in data) throw Error('Transfer failed');
    reply = data;
  };
  await receive({ data: { id: 3, kind: 'picture', colours: 'picture', side: 1 } });
  expect(reply).toEqual({ id: 3, error: 'Error: Transfer failed' });
  expect(pictures.map(p => p.closed)).toEqual([1]);
});
