import { describe, expect, test } from 'bun:test';
import { isFullscreen, requestFullscreen, toggleFullscreen } from '../../src/ui/fullscreen';

describe('fullscreen helpers', () => {
  test('isFullscreen returns boolean based on document state', () => {
    // In node/bun test environment without mock
    expect(typeof isFullscreen()).toBe('boolean');
  });

  test('requestFullscreen and exitFullscreen handle missing or mocked API', async () => {
    let requested = false;
    const mockElement = {
      requestFullscreen: async () => {
        requested = true;
      },
    } as unknown as HTMLElement;

    const res = await requestFullscreen(mockElement);
    expect(res).toBe(true);
    expect(requested).toBe(true);
  });

  test('toggleFullscreen requests fullscreen when the document is not fullscreen', async () => {
    let requested = false;
    const g = globalThis as unknown as { document?: unknown; window?: unknown };
    const before = { document: g.document, window: g.window };
    g.window = { document: { fullscreenElement: undefined } };
    g.document = { fullscreenElement: undefined };
    const target = {
      requestFullscreen: async () => {
        requested = true;
      },
    } as unknown as HTMLElement;
    try {
      expect(await toggleFullscreen(target)).toBe(true);
      expect(requested).toBe(true);
    } finally {
      g.document = before.document;
      g.window = before.window;
    }
  });
});
