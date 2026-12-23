import { describe, expect, test } from 'bun:test';
import { WEBGPU_BOOT_KEY, markWebGpuBoot, resolveBackendWish } from '../../src/render/gpu-backend';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const store = new Map<string, string>();
  return {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, value),
    removeItem: key => void store.delete(key),
  };
}

describe('WebGPU switch', () => {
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
