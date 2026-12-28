import type { Engine } from '@babylonjs/core/Engines/engine';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import { QUALITY_SETTINGS, type Quality } from '../quality-levels';
import { artUrl, parseCatalog, type ArtCatalog, type Spec, type ArtEntry } from './catalog';
import { chooseCodec, uploadKtx } from './ktx';

export interface CityArt {
  readonly catalog: ArtCatalog;
  readonly quality: Quality;
  setQuality(q: Quality): void;
  watch(key: string, apply: (tex: Texture) => void): () => void;
}

const MAX_LOADS = 6;
/** The city starts without the new art rather than wait longer than this for its catalog. */
const CATALOG_TIMEOUT_MS = 8000;
const installing = new WeakMap<Scene, Promise<CityArt | undefined>>();
const installed = new WeakMap<Scene, CityArt>();

export function cityArt(scene: Scene): CityArt | undefined {
  return installed.get(scene);
}

async function request(path: string, signal: AbortSignal) {
  const response = await fetch(artUrl(path), {
    signal,
    mode: 'same-origin',
    redirect: 'error',
    cache: path === 'catalog.json' ? 'no-cache' : 'default',
  });
  if (!response.ok) throw new Error('City asset unavailable');
  return response;
}

export async function installCityArt(
  scene: Scene,
  quality: Quality,
  timeoutMs = CATALOG_TIMEOUT_MS,
  graphicsLost?: AbortSignal,
): Promise<CityArt | undefined> {
  if (graphicsLost?.aborted || scene.isDisposed || !scene.getEngine().getRenderingCanvas()) return;
  const pending = installing.get(scene);
  if (pending) return pending;
  const controller = new AbortController();
  const close = () => {
    controller.abort();
    installed.delete(scene);
    installing.delete(scene);
  };
  graphicsLost?.addEventListener('abort', close, { once: true });
  scene.onDisposeObservable.addOnce(() => {
    graphicsLost?.removeEventListener('abort', close);
    close();
  });
  const { signal } = controller;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const job = request('catalog.json', signal)
    .then(r => r.json())
    .then(data => {
      if (signal.aborted) return;
      const art = library(scene, quality, parseCatalog(data), signal);
      installed.set(scene, art);
      return art;
    })
    .catch(() => undefined)
    .finally(() => clearTimeout(timer));
  installing.set(scene, job);
  return job;
}

function codecFor(scene: Scene, spec: Spec) {
  const engine = scene.getEngine() as Engine;
  const gl = !engine.isWebGPU && engine.webGLVersion === 2 ? engine._gl : undefined;
  return chooseCodec(gl, spec);
}

async function upload(scene: Scene, { spec, codec, controller }: Slot) {
  const { signal } = controller;
  const engine = scene.getEngine() as Engine;
  if (codec !== 'webp') {
    try {
      const bytes = await (await request(spec[codec], signal)).arrayBuffer();
      signal.throwIfAborted();
      return uploadKtx(engine, bytes, codec, spec);
    } catch {
      signal.throwIfAborted();
    }
  }
  const blob = await (await request(spec.webp, signal)).blob();
  signal.throwIfAborted();
  const bitmap = await createImageBitmap(blob, {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  try {
    signal.throwIfAborted();
    if (bitmap.width !== spec.width || bitmap.height !== spec.height)
      throw new Error('City texture dimensions');
    // Babylon uploads a decoded bitmap synchronously on both WebGL and WebGPU.
    const internal = engine.createTexture(
      artUrl(spec.webp),
      false,
      false,
      scene,
      Texture.TRILINEAR_SAMPLINGMODE,
      null,
      null,
      bitmap,
    );
    if (!internal.isReady) {
      internal.dispose();
      throw new Error('City texture upload failed');
    }
    return internal;
  } finally {
    bitmap.close();
  }
}

interface Slot {
  id: string;
  spec: Spec;
  codec: ReturnType<typeof chooseCodec>;
  clamp: boolean;
  controller: AbortController;
  users: Set<Subscription>;
  texture?: Texture;
}
interface Subscription {
  entry: ArtEntry;
  clamp: boolean;
  apply: (tex: Texture) => void;
  current?: Slot;
  pending?: Slot;
}

function library(
  scene: Scene,
  quality: Quality,
  catalog: ArtCatalog,
  lifetime: AbortSignal,
): CityArt {
  const subscriptions = new Set<Subscription>();
  const slots = new Map<string, Slot>();
  const queue = new Set<Slot>();
  let loading = 0;

  function release(sub: Subscription, slot?: Slot) {
    if (!slot || !slot.users.delete(sub) || slot.users.size) return;
    slots.delete(slot.id);
    queue.delete(slot);
    slot.controller.abort();
    slot.texture?.dispose();
  }

  function publish(sub: Subscription, slot: Slot) {
    if (sub.pending !== slot || !slot.texture) return;
    const old = sub.current;
    sub.pending = undefined;
    sub.current = slot;
    try {
      sub.apply(slot.texture);
    } catch (error) {
      console.warn('City texture subscriber failed', error);
    } finally {
      if (sub.current !== old) release(sub, old);
    }
  }

  async function load(slot: Slot) {
    const signal = slot.controller.signal;
    const internal = await upload(scene, slot);
    if (signal.aborted) {
      internal.dispose();
      return;
    }
    const texture = new Texture(null, scene, {
      internalTexture: internal,
      invertY: false,
      gammaSpace: false,
      samplingMode: Texture.TRILINEAR_SAMPLINGMODE,
    });
    texture.name = slot.id;
    texture.anisotropicFilteringLevel = QUALITY_SETTINGS[quality].anisotropy;
    texture.wrapU = texture.wrapV = slot.clamp
      ? Texture.CLAMP_ADDRESSMODE
      : Texture.WRAP_ADDRESSMODE;
    slot.texture = texture;
    for (const sub of [...slot.users]) publish(sub, slot);
  }

  function pump() {
    while (loading < MAX_LOADS && queue.size) {
      const slot = queue.values().next().value!;
      queue.delete(slot);
      loading++;
      void load(slot)
        .catch(() => {
          // Failed replacements leave all current bindings intact.
          for (const sub of slot.users) {
            sub.pending = undefined;
            release(sub, slot);
          }
        })
        .finally(() => {
          loading--;
          pump();
        });
    }
  }

  function select(sub: Subscription) {
    // The old film art tier is what the current high level ships; fall back to high if a
    // newer catalog drops it.
    const spec = quality === 'high' ? (sub.entry.film ?? sub.entry.high) : sub.entry[quality];
    const codec = codecFor(scene, spec);
    const id = (sub.clamp ? 'clamp:' : 'tile:') + spec[codec];
    if (sub.pending?.id === id) return;
    release(sub, sub.pending);
    sub.pending = undefined;
    if (sub.current?.id === id) return;
    let slot = slots.get(id);
    if (!slot) {
      slot = {
        id,
        spec,
        codec,
        clamp: sub.clamp,
        controller: new AbortController(),
        users: new Set(),
      };
      slots.set(id, slot);
      queue.add(slot);
    }
    slot.users.add(sub);
    sub.pending = slot;
    publish(sub, slot);
    pump();
  }

  function unsubscribe(sub: Subscription) {
    if (!subscriptions.delete(sub)) return;
    release(sub, sub.pending);
    release(sub, sub.current);
    sub.current = sub.pending = undefined;
  }
  lifetime.addEventListener('abort', () => {
    for (const sub of subscriptions) unsubscribe(sub);
  });
  return {
    catalog,
    get quality() {
      return quality;
    },
    setQuality(q) {
      quality = q;
      for (const sub of subscriptions) select(sub);
    },
    watch(key, apply) {
      if (lifetime.aborted || !Object.hasOwn(catalog.textures, key)) return () => {};
      const sub = {
        entry: catalog.textures[key]!,
        clamp: key.startsWith('atlas-') || key.startsWith('light/'),
        apply,
      };
      subscriptions.add(sub);
      select(sub);
      return () => unsubscribe(sub);
    },
  };
}
