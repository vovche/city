import { expect, test } from 'bun:test';
import { createCityMapUi } from '../../src/ui/city-map';

test('reopening the full map without a HUD retries only after both image paths fail', async () => {
  const element = () => ({
    dataset: {},
    classList: { toggle() {} },
    getContext: () => null,
    addEventListener() {},
    setAttribute() {},
    append() {},
    prepend() {},
    replaceChildren() {},
    remove() {},
  });
  const images: EventTarget[] = [];
  let requests = 0;
  const globals = globalThis as Record<string, unknown>;
  const fake = {
    document: { body: element(), createElement: element, createElementNS: element },
    requestAnimationFrame() {},
    createImageBitmap() {},
    fetch: async () => {
      requests++;
      return new Response(null, { status: 503 });
    },
    Image: class extends EventTarget {
      naturalWidth = 8192;
      constructor() {
        super();
        images.push(this);
      }
    },
  };
  const saved = new Map(Object.keys(fake).map(key => [key, globals[key]]));
  Object.assign(globals, fake);
  let map: ReturnType<typeof createCityMapUi> | undefined;
  try {
    map = createCityMapUi({ places: [], getPose: () => null, onTeleport() {} });
    map.open();
    await Promise.resolve();
    expect(images).toHaveLength(1);
    map.close();
    map.open();
    expect(requests).toBe(1);
    images[0]!.dispatchEvent(new Event('error'));
    for (let frame = 0; frame < 10; frame++) map.update();
    expect(requests).toBe(1);
    map.close();
    map.open();
    await Promise.resolve();
    expect(requests).toBe(2);
    expect(images).toHaveLength(2);
    images[1]!.dispatchEvent(new Event('load'));
    map.close();
    map.open();
    expect(requests).toBe(2);
  } finally {
    map?.dispose();
    for (const [key, value] of saved)
      if (value === undefined) delete globals[key];
      else globals[key] = value;
  }
});
