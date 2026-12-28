import { expect, test } from 'bun:test';
import { createFullMapImage, watchMapImage } from '../../src/ui/map-image';

test('the closed map drops its decoded pixels and reuses the JPEG without refetching', async () => {
  const savedFetch = globalThis.fetch;
  const savedBitmap = globalThis.createImageBitmap;
  const savedImage = globalThis.Image;
  let requests = 0;
  let closed = 0;
  const blobs: Blob[] = [];
  const url = '/test-retention.jpg';
  let redraws = 0;
  const map = createFullMapImage(url, () => redraws++, 0);
  let stopHud: (() => void) | undefined;
  const expire = () => new Promise(resolve => setTimeout(resolve, 10));
  try {
    Object.assign(globalThis, {
      Image: class {},
      fetch: async () => {
        requests++;
        return new Response(new Blob(['JPEG']));
      },
      createImageBitmap: async (blob: Blob) => {
        blobs.push(blob);
        return { close: () => closed++ };
      },
    });
    map.open();
    await expire();
    const first = map.picture();
    expect(first).toBeTruthy();
    expect(redraws).toBe(1);

    // Reopening immediately keeps the decoded copy.
    map.close();
    map.open();
    await expire();
    expect(map.picture()).toBe(first);
    expect(closed).toBe(0);
    map.close();
    await expire();
    expect(closed).toBe(1);
    expect(map.picture()).toBeNull();

    map.open();
    await expire();
    expect(redraws).toBe(2);
    expect(blobs).toHaveLength(2);
    expect(blobs[1]).toBe(blobs[0]!);
    expect(requests).toBe(1);

    // Closing cannot invalidate the shared HUD picture.
    const second = map.picture();
    expect(second).not.toBe(first);
    stopHud = watchMapImage(url, picture => expect(picture).toBe(second!));
    map.close();
    await expire();
    expect(closed).toBe(1);
    expect(map.picture()).toBeNull();
    stopHud();
    expect(closed).toBe(2);

    map.open();
    await expire();
    map.close();
    map.dispose();
    await expire();
    expect(closed).toBe(3);
    expect(requests).toBe(1);
  } finally {
    map.dispose();
    stopHud?.();
    Object.assign(globalThis, {
      fetch: savedFetch,
      createImageBitmap: savedBitmap,
      Image: savedImage,
    });
  }
});
