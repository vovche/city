import { describe, expect, test } from 'bun:test';
import { budgetOf, makeRoom, MAX_BYTES, MAX_STARRED, mayStar } from '../../src/replay/retention';
import { createReplayStore, memoryBackend } from '../../src/replay/store';
import { FORMAT, type ClipMeta } from '../../src/replay/types';

const meta = (id: string, created: number, starred = false, size = 100): ClipMeta => ({
  id,
  title: id,
  created,
  starred,
  size,
  seconds: 14,
  format: FORMAT,
  map: 'm',
  gzip: false,
  path: [],
});

describe('replay retention', () => {
  test('the oldest without a star goes first, for the count and for the bytes', () => {
    const metas = [meta('a', 1, true), meta('c', 3), meta('b', 2)];
    expect(makeRoom(metas, 100, 1000, 3)).toEqual({ fits: true, evict: ['b'] });
    expect(makeRoom(metas, 850, 1000, 9)).toEqual({ fits: true, evict: ['b', 'c'] });
  });

  test('nothing is evicted when the starred alone leave no room', () => {
    const metas = [meta('a', 1, true, 900), meta('b', 2, false, 50)];
    expect(makeRoom(metas, 200, 1000)).toEqual({ fits: false, evict: [] });
  });

  test('the budget follows a small quota and stars have a limit', () => {
    expect(budgetOf(undefined)).toBe(MAX_BYTES);
    expect(budgetOf(10_000_000)).toBe(2_000_000);
    const starred = Array.from({ length: MAX_STARRED }, (_, i) => meta(`${i}`, i, true));
    expect(mayStar(starred)).toBe(false);
    expect(mayStar(starred.slice(1))).toBe(true);
  });

  test('refused storage keeps clips in memory', async () => {
    const store = await createReplayStore(async () => {
      throw new Error('SecurityError');
    });
    expect(store.persistent).toBe(false);
    expect(await store.add(meta('a', 1), new Uint8Array(100))).toBe(true);
    expect(await store.list()).toHaveLength(1);
  });

  test('a full disk evicts, and then falls back to memory', async () => {
    const disk = memoryBackend();
    let room = 2;
    const full = {
      ...disk,
      async put(next: ClipMeta, data: Uint8Array) {
        if ((await disk.list()).length >= room) throw new Error('QuotaExceededError');
        await disk.put(next, data);
      },
    };
    const store = await createReplayStore(async () => full);
    for (const [i, id] of ['a', 'b', 'c'].entries())
      expect(await store.add(meta(id, i), new Uint8Array(100))).toBe(true);
    expect((await store.list()).map(m => m.id).sort()).toEqual(['b', 'c']);
    expect(store.persistent).toBe(true);
    room = 0;
    expect(await store.add(meta('d', 9), new Uint8Array(100))).toBe(true);
    expect(store.persistent).toBe(false);
    expect((await store.list()).map(m => m.id)).toEqual(['d']);
  });
});
