import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  createMinimapImage as makeImage,
  MINIMAP_HIDING_CLASSES,
} from '../../src/drive/minimap-image';
import { watchMapImage } from '../../src/ui/map-image';

const globals = globalThis as Record<string, unknown>;
const saved = {
  document: globals.document,
  Image: globals.Image,
  fetch: globals.fetch,
  createImageBitmap: globals.createImageBitmap,
};
const cleanup: (() => void)[] = [];
function createMinimapImage(url: string, redraw: () => void) {
  const image = makeImage(url, redraw);
  cleanup.push(image.dispose);
  return image;
}
let classes: Set<string>;
let images: FakeImage[];

class FakeImage {
  decoding = '';
  decode?: () => Promise<void>;
  src = '';
  complete = false;
  naturalWidth = 0;
  private load = (): void => {};
  private error = (): void => {};
  constructor() {
    images.push(this);
  }
  addEventListener(name: 'load' | 'error', listener: () => void): void {
    this[name] = listener;
  }
  arrive(): void {
    this.complete = true;
    this.naturalWidth = 8192;
    this.load();
  }
  fail(): void {
    this.complete = true;
    this.error();
  }
}

beforeEach(() => {
  classes = new Set();
  images = [];
  globals.document = { body: { classList: { contains: (name: string) => classes.has(name) } } };
  globals.Image = FakeImage;
  globals.createImageBitmap = undefined;
});
afterEach(() => {
  for (const dispose of cleanup.splice(0)) dispose();
  for (const [name, value] of Object.entries(saved))
    if (value === undefined) delete globals[name];
    else globals[name] = value;
});

describe('minimap picture', () => {
  test('a phone never downloads it', () => {
    classes.add('bell--touch').add('bell--minimal');
    const minimap = createMinimapImage('/map.jpg', () => {});
    for (let i = 0; i < 5; i++) expect(minimap.visible(true)).toBe(false);
    expect(minimap.picture()).toBeNull();
    expect(images).toHaveLength(0);
  });

  test('outside the car it is neither visible nor downloaded', () => {
    const minimap = createMinimapImage('/map.jpg', () => {});
    expect(minimap.visible(false)).toBe(false);
    expect(images).toHaveLength(0);
  });

  test('a computer starts the download at once and draws again when it arrives', () => {
    let redraws = 0;
    const minimap = createMinimapImage('/map.jpg', () => redraws++);
    expect(minimap.visible(true)).toBe(true);
    expect(images.map(image => image.src)).toEqual(['/map.jpg']);
    expect(redraws).toBe(1);
    expect(minimap.picture()).toBeNull();
    images[0]!.arrive();
    expect(redraws).toBe(2);
    expect(minimap.picture()).toBe(images[0] as unknown as HTMLImageElement);
    minimap.visible(true);
    expect(redraws).toBe(2);
  });

  test('the first canvas draw waits for decoding even after the download completes', async () => {
    let redraws = 0;
    const minimap = createMinimapImage('/map.jpg', () => redraws++);
    minimap.visible(true);
    const image = images[0]!;
    let finish!: () => void;
    image.decode = () => new Promise(resolve => (finish = resolve));
    image.arrive();
    expect(minimap.picture()).toBeNull();
    expect(redraws).toBe(1);
    minimap.visible(false);
    minimap.visible(true);
    expect(images).toHaveLength(1);
    expect(minimap.picture()).toBeNull();
    finish();
    await Promise.resolve();
    expect(minimap.picture()).toBe(image as unknown as HTMLImageElement);
    expect(redraws).toBe(3);
  });

  test('a loaded picture stays usable if the browser rejects decode', async () => {
    const minimap = createMinimapImage('/map.jpg', () => {});
    minimap.visible(true);
    const image = images[0]!;
    image.decode = () => Promise.reject(new Error('decode unavailable'));
    image.arrive();
    await Promise.resolve();
    expect(minimap.picture()).toBe(image as unknown as HTMLImageElement);
  });

  test('an HTTP error uses one shared image fallback', async () => {
    let bitmaps = 0;
    globals.fetch = async () => new Response(null, { status: 503 });
    globals.createImageBitmap = async () => bitmaps++;
    const minimap = createMinimapImage('/map.jpg', () => {});
    minimap.visible(true);
    await Promise.resolve();
    const fullMap: unknown[] = [];
    cleanup.push(watchMapImage('/map.jpg', picture => fullMap.push(picture)));
    expect(bitmaps).toBe(0);
    expect(images.map(image => image.src)).toEqual(['/map.jpg']);
    images[0]!.arrive();
    expect(fullMap).toEqual([images[0]]);
    expect(minimap.picture()).toBe(images[0] as unknown as HTMLImageElement);
  });

  for (const [state, expected] of [
    ['pending', 1],
    ['failed', 2],
  ] as const)
    test(`reappearing with a ${state} request draws once and retries only a failure`, async () => {
      let requests = 0;
      globals.createImageBitmap = async () => {};
      globals.fetch = async () => {
        requests++;
        return new Response(null, { status: 503 });
      };
      let redraws = 0;
      const minimap = createMinimapImage('/map.jpg', () => {
        if (++redraws === 2) minimap.visible(true);
      });
      minimap.visible(true);
      if (state === 'failed') {
        await Promise.resolve();
        images[0]!.fail();
      }
      for (let frame = 0; frame < 10; frame++) minimap.visible(true);
      expect(requests).toBe(1);
      minimap.visible(false);
      minimap.visible(true);
      await Promise.resolve();
      expect(requests).toBe(expected);
      expect(images).toHaveLength(expected);
      images.at(-1)!.arrive();
      expect(minimap.picture()).toBe(images.at(-1) as unknown as HTMLImageElement);
      expect(redraws).toBe(3);
    });

  test('teardown during a bitmap retry releases it once and skips removed watchers', async () => {
    let requests = 0;
    let closed = 0;
    let late = 0;
    globals.fetch = async () => new Response(null, { status: ++requests === 1 ? 503 : 200 });
    globals.createImageBitmap = async () => ({ close: () => closed++ });
    let finish!: () => void;
    const delivered = new Promise<void>(resolve => (finish = resolve));
    const first = watchMapImage('/map.jpg', () => {
      first();
      second();
      finish();
    });
    await Promise.resolve();
    images[0]!.fail();
    expect(requests).toBe(1);
    const second = watchMapImage('/map.jpg', () => late++);
    cleanup.push(first, second);
    expect(requests).toBe(2);
    await delivered;
    expect(closed).toBe(1);
    expect(late).toBe(0);
  });

  test('after a failed image a later watcher retries once for all waiting maps', () => {
    const minimap = createMinimapImage('/map.jpg', () => {});
    minimap.visible(true);
    images[0]!.fail();
    expect(images).toHaveLength(1);
    const fullMap: unknown[] = [];
    cleanup.push(watchMapImage('/map.jpg', picture => fullMap.push(picture)));
    const other = createMinimapImage('/map.jpg', () => {});
    other.visible(true);
    expect(images).toHaveLength(2);
    images[1]!.arrive();
    expect(fullMap).toEqual([images[1]]);
    expect(minimap.picture()).toBe(images[1] as unknown as HTMLImageElement);
    expect(other.picture()).toBe(minimap.picture());
  });

  test('a redraw can replace another watcher without delivering twice', () => {
    const calls: string[] = [];
    const first = watchMapImage('/map.jpg', () => {
      calls.push('first');
      second();
      cleanup.push(watchMapImage('/map.jpg', () => calls.push('replacement')));
      first();
    });
    const second = watchMapImage('/map.jpg', () => calls.push('removed'));
    cleanup.push(first, second);
    images[0]!.arrive();
    expect(calls).toEqual(['first', 'replacement']);
  });

  test('the first redraw can dispose a minimap that received a cached bitmap', async () => {
    let closed = 0;
    globals.fetch = async () => new Response(null);
    globals.createImageBitmap = async () => ({ close: () => closed++ });
    await new Promise(resolve => cleanup.push(watchMapImage('/map.jpg', resolve)));
    const releaseMap = cleanup.pop()!;
    let redraws = 0;
    const minimap = createMinimapImage('/map.jpg', () => {
      if (++redraws === 1) minimap.dispose();
    });
    minimap.visible(true);
    releaseMap();
    expect(closed).toBe(1);
    expect(redraws).toBe(1);
  });

  test('an HTTP response after the last release cannot start a fallback', async () => {
    globals.fetch = async () => new Response(null, { status: 503 });
    globals.createImageBitmap = async () => {};
    const release = watchMapImage('/map.jpg', () => {});
    release();
    await Promise.resolve();
    expect(images).toHaveLength(0);
  });

  test('the two maps share a single bitmap and the last release closes it', async () => {
    let fetched = 0;
    let closed = 0;
    const bitmap = { width: 8192, height: 8192, close: () => closed++ } as unknown as ImageBitmap;
    globals.fetch = async () => {
      fetched++;
      return new Response(new Blob());
    };
    globals.createImageBitmap = async () => bitmap;
    const minimap = createMinimapImage('/map.jpg', () => {});
    minimap.visible(true);
    const first = await new Promise(resolve => cleanup.push(watchMapImage('/map.jpg', resolve)));
    expect(first).toBe(bitmap);
    expect(minimap.picture()).toBe(bitmap);
    expect(fetched).toBe(1);
    expect(images).toHaveLength(0);
    minimap.dispose();
    expect(closed).toBe(0);
    cleanup.pop()!();
    expect(closed).toBe(1);
    expect(minimap.picture()).toBeNull();
  });

  test('disposing while decoding closes the late bitmap without a redraw', async () => {
    let finish!: (bitmap: ImageBitmap) => void;
    let started!: () => void;
    let closed = 0;
    let redraws = 0;
    const decoding = new Promise<void>(resolve => (started = resolve));
    globals.fetch = async () => new Response(new Blob());
    globals.createImageBitmap = () =>
      new Promise<ImageBitmap>(resolve => {
        finish = resolve;
        started();
      });
    const minimap = createMinimapImage('/map.jpg', () => redraws++);
    minimap.visible(true);
    await decoding;
    minimap.dispose();
    finish({ close: () => closed++ } as unknown as ImageBitmap);
    await Promise.resolve();
    expect(closed).toBe(1);
    expect(redraws).toBe(1);
    expect(minimap.picture()).toBeNull();
  });

  for (const name of MINIMAP_HIDING_CLASSES)
    test(`${name}: appearing while driving loads once and asks for a redraw`, () => {
      classes.add(name);
      let redraws = 0;
      const minimap = createMinimapImage('/map.jpg', () => redraws++);
      expect(minimap.visible(true)).toBe(false);
      expect(redraws).toBe(0);
      classes.delete(name);
      expect(minimap.visible(true)).toBe(true);
      expect(redraws).toBe(1);
      classes.add(name);
      expect(minimap.visible(true)).toBe(false);
      classes.delete(name);
      expect(minimap.visible(true)).toBe(true);
      expect(redraws).toBe(2);
      expect(images).toHaveLength(1);
    });

  test('the class list is the one of the style sheets', () => {
    const css = (name: string) =>
      readFileSync(new URL(`../../src/ui/${name}`, import.meta.url), 'utf8');
    const hiding = new Set<string>();
    for (const [, selectors, body] of css('hud-parts.css').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/display:\s*none/.test(body!)) continue;
      for (const selector of selectors!.split(',')) {
        const match = /^body\.([\w-]+) \.bell-drive-map$/.exec(selector.trim());
        if (match) hiding.add(match[1]!);
      }
    }
    expect(css('hud-regions.css')).toContain(
      'body.bell--hud-hidden .bell-hud__region > :not(.bell-hud-panel)',
    );
    hiding.add('bell--hud-hidden');
    expect([...hiding].sort()).toEqual([...MINIMAP_HIDING_CLASSES].sort());
  });
});
