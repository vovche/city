import { describe, expect, test } from 'bun:test';
import { WEBGPU_BOOT_KEY, markWebGpuBoot, resolveBackendWish } from '../../src/render/gpu-backend';
import {
  DEFAULT_DIAG,
  loadDiagSettings,
  saveDiagSettings,
  webGpuRestartUrl,
} from '../../src/ui/diag-settings';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const store = new Map<string, string>();
  return {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, value),
    removeItem: key => void store.delete(key),
  };
}

describe('WebGPU switch', () => {
  for (const enabled of [false, true]) {
    const option = enabled ? '0' : '1';
    const link = `https://example.test/drive?time=dusk&webgpu=${option}#play=room`;
    test(`an explicit switch overrules a link with webgpu=${option} without losing the room`, () => {
      const storage = memoryStorage();
      saveDiagSettings(storage, { ...DEFAULT_DIAG, webgpu: enabled });
      const next = webGpuRestartUrl(link, enabled, storage);
      expect(next.href).toBe('https://example.test/drive?time=dusk#play=room');
      expect(
        resolveBackendWish(loadDiagSettings(storage).webgpu, next.search, storage).webgpu,
      ).toBe(enabled);
    });

    test(`the switch can override webgpu=${option} even if preferences cannot be saved`, () => {
      const storage = memoryStorage();
      saveDiagSettings(storage, { ...DEFAULT_DIAG, webgpu: !enabled });
      const next = webGpuRestartUrl(link, enabled, storage);
      expect(
        resolveBackendWish(loadDiagSettings(storage).webgpu, next.search, storage).webgpu,
      ).toBe(enabled);
      expect(next.hash).toBe('#play=room');
      expect(next.searchParams.get('time')).toBe('dusk');
    });
  }

  test('off by default, on when saved or forced by URL', () => {
    expect(resolveBackendWish(false, '', null)).toEqual({ webgpu: false, note: null });
    expect(resolveBackendWish(true, '', null).webgpu).toBe(true);
    expect(resolveBackendWish(false, '?webgpu=1', null).webgpu).toBe(true);
    expect(resolveBackendWish(true, '?webgpu=0', null).webgpu).toBe(false);
  });

  test('a start that never proved WebGPU falls back to WebGL2 with a note', () => {
    const storage = memoryStorage();
    markWebGpuBoot(storage, 'pending');
    const wish = resolveBackendWish(true, '', storage);
    expect(wish.webgpu).toBe(false);
    expect(wish.note).toContain('WebGPU');
    // An explicit ?webgpu=1 still tries again.
    expect(resolveBackendWish(true, '?webgpu=1', storage).webgpu).toBe(true);
    markWebGpuBoot(storage, 'ok');
    expect(storage.getItem(WEBGPU_BOOT_KEY)).toBe('ok');
    expect(resolveBackendWish(true, '', storage)).toEqual({ webgpu: true, note: null });
  });
});
