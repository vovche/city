import { HttpError } from '../app/world-cache';
import type { PreparedTile, TileWorkerReply, TileWorkerRequest } from './tile-worker';

/** Decodes a GLB off the main thread; unsupported geometry always takes the glTF path. */
export interface TileDecoder {
  (glb: ArrayBuffer, binary?: boolean): Promise<ArrayBuffer>;
  /** Consume optional worker output once, using the exact returned packet. */
  takePrepared?(glb: ArrayBuffer): PreparedTile | undefined;
  /** Load a staged city GLB in the worker, optionally packing compatible geometry. */
  loadSource?(url: string, bytes?: number | null, binary?: boolean): Promise<ArrayBuffer>;
}

/** Minimal Worker surface so tests can supply a fake. */
export interface TileWorkerLike {
  onmessage: ((event: { data: TileWorkerReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  postMessage(message: TileWorkerRequest, transfer: Transferable[]): void;
  terminate(): void;
}

/** Wraps a worker in a request/response decoder; a worker crash rejects every pending request. */
export function createTileDecoder(spawn: () => TileWorkerLike | Worker) {
  let worker: TileWorkerLike | Worker | null = null;
  let nextId = 1;
  const prepared = new WeakMap<ArrayBuffer, PreparedTile>();
  const pending = new Map<
    number,
    { binaryUrl: boolean; resolve: (glb: ArrayBuffer) => void; reject: (error: Error) => void }
  >();

  const failAll = (message: string): void => {
    const waiting = [...pending.values()];
    pending.clear();
    worker?.terminate();
    worker = null;
    for (const entry of waiting) entry.reject(new Error(message));
  };

  const ensure = (): TileWorkerLike | Worker => {
    if (worker) return worker;
    const created = spawn();
    created.onmessage = (event: { data: TileWorkerReply }) => {
      if (worker !== created) return;
      const reply = event.data;
      const entry = pending.get(reply.id);
      if (!entry) return;
      pending.delete(reply.id);
      if ('status' in reply) entry.reject(new HttpError(reply.status, reply.url));
      else if ('error' in reply) entry.reject(new Error(reply.error));
      else if (!(reply.glb instanceof ArrayBuffer))
        entry.reject(new Error('Expected an ArrayBuffer from the tile worker'));
      else {
        if (entry.binaryUrl && reply.prepared) prepared.set(reply.glb, reply.prepared);
        entry.resolve(reply.glb);
      }
    };
    created.onerror = () => {
      if (worker === created) failAll('tile worker crashed');
    };
    worker = created;
    return created;
  };

  const send = (request: TileWorkerRequest) =>
    new Promise<ArrayBuffer>((resolve, reject) => {
      const { id } = request;
      pending.set(id, { resolve, reject, binaryUrl: 'url' in request && request.binary === true });
      try {
        ensure().postMessage(request, 'glb' in request ? [request.glb] : []);
      } catch (error) {
        pending.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });

  const decode = (glb: ArrayBuffer, binary?: boolean) => send({ id: nextId++, glb, binary });
  decode.loadSource = (url: string, bytes?: number | null, binary?: boolean) =>
    send(
      binary === undefined ? { id: nextId++, url, bytes } : { id: nextId++, url, bytes, binary },
    );
  decode.takePrepared = (glb: ArrayBuffer) => {
    const value = prepared.get(glb);
    prepared.delete(glb);
    return value;
  };
  return decode;
}

let shared: TileDecoder | null | undefined;

/** The browser's shared worker-backed decoder; null where Workers are unavailable (tests, SSR). */
export function defaultTileDecoder(): TileDecoder | null {
  if (shared !== undefined) return shared;
  const browser = typeof window !== 'undefined' && typeof Worker !== 'undefined';
  shared = browser
    ? createTileDecoder(
        () =>
          new Worker(new URL('./tile-worker.ts', import.meta.url), {
            type: 'module',
          }),
      )
    : null;
  return shared;
}
