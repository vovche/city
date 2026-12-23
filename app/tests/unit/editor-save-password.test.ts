import { afterEach, describe, expect, test } from 'bun:test';
import { open, type Harness } from './cb-b0-harness';
import { SAVE_PASSWORD, savePasswordValid } from '../../src/build/file-controller';

let h: Harness | null = null;
afterEach(() => {
  h?.close();
  h = null;
});

describe('editor save password', () => {
  test('a wrong password never downloads the session or marks it saved', () => {
    expect(SAVE_PASSWORD).toBe('1986');
    expect(savePasswordValid('1986')).toBe(true);
    expect(savePasswordValid('')).toBe(false);
    expect(savePasswordValid('1985')).toBe(false);

    h = open();
    const e = h.editor;
    e.session.upsertFence({
      id: 'f/1',
      pts: [
        [10, 10],
        [50, 10],
      ],
      type: 'fence_wood',
      height: 1.3,
    });
    e.requestSave();
    expect(e.saveWindowOpen).toBe(true);

    const downloads: string[] = [];
    const previousDocument = globalThis.document;
    const previousCreate = URL.createObjectURL;
    const previousRevoke = URL.revokeObjectURL;
    globalThis.document = {
      ...previousDocument,
      createElement: () => {
        const link = {
          href: '',
          download: '',
          click() {
            downloads.push(link.download);
          },
        };
        return link as unknown as HTMLElement;
      },
    } as unknown as Document;
    URL.createObjectURL = () => 'blob:test';
    URL.revokeObjectURL = () => {};
    try {
      expect(e.confirmSave('')).toBe('bad-password');
      expect(e.confirmSave('0000')).toBe('bad-password');
      expect(downloads).toEqual([]);
      expect(e.saveWindowOpen).toBe(true);
      expect(e.unsaved).toBe(true);

      expect(e.confirmSave('1986')).toBe('saved');
      expect(downloads).toEqual(['okhtyrka.edits']);
      expect(e.saveWindowOpen).toBe(false);
      expect(e.unsaved).toBe(false);
    } finally {
      globalThis.document = previousDocument;
      URL.createObjectURL = previousCreate;
      URL.revokeObjectURL = previousRevoke;
    }
  });
});
