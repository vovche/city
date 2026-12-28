import { Observable } from '@babylonjs/core/Misc/observable';
import type { Scene } from '@babylonjs/core/scene';
import { expect, test } from 'bun:test';
import {
  markWebGpuBoot,
  observeWebGpuBoot,
  resolveBackendWish,
  WEBGPU_BOOT_KEY,
} from '../../src/render/gpu-backend';

function launch(isWebGPU = true) {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  markWebGpuBoot(storage, 'pending');
  const rendered = new Observable<Scene>();
  let now = 0;
  const proof = observeWebGpuBoot(storage, isWebGPU, rendered, () => now);
  const scene = {} as Scene;
  return {
    proof,
    rendered,
    frame(time: number) {
      now = time;
      rendered.notifyObservers(scene);
    },
    mark: () => storage.getItem(WEBGPU_BOOT_KEY),
    next: () => resolveBackendWish(true, '', storage).webgpu,
  };
}

test('a WebGL fallback clears the WebGPU trial and cannot claim a WebGPU success', () => {
  const { proof, rendered, frame, mark } = launch(false);
  expect(proof).toBeNull();
  expect(rendered.hasObservers()).toBe(false);
  frame(60_000);
  expect(mark()).toBeNull();
});

test('WebGPU must still draw eight seconds after the town is ready', () => {
  const { proof, rendered, frame, mark, next } = launch();
  frame(20_000);
  expect(next()).toBe(false);
  proof!.ready();
  frame(27_999);
  expect(mark()).toBe('pending');
  frame(28_000);
  expect(mark()).toBe('ok');
  expect(next()).toBe(true);
  expect(rendered.hasObservers()).toBe(false);
  proof!.dispose();
});

test('a disposed WebGPU trial cannot be proved by a later frame', () => {
  const { proof, rendered, frame, mark, next } = launch();
  proof!.ready();
  proof!.dispose();
  frame(60_000);
  expect(mark()).toBe('pending');
  expect(next()).toBe(false);
  expect(rendered.hasObservers()).toBe(false);
});
