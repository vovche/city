// Sends megabytes to the GPU in slices, a few per frame: one large upload is a hitch, on phones a
// visible one. Every feature that streams buffers or textures while the game runs uses the same
// queue, so that two of them never fill the same frame.
import { timed } from './city-log';
import { bufferTarget, type BufferPool, type BufferKind, type PooledBuffer } from './buffer-pool';
import type { RawGl } from './city-layer';

/** Work in slices. It must leave no buffer, vertex array or pixel-store setting behind. */
export interface UploadTask {
  /** Sends about `bytes` more and returns how many it sent; 0 is taken for "nothing to send yet". */
  step(bytes: number): number;
  /** Everything is sent. */
  readonly done: boolean;
}

export interface UploadQueue {
  /** Resolves when the task is done; false when the queue was closed or `wanted` said no. */
  run(task: UploadTask, wanted?: () => boolean): Promise<boolean>;
  /** A buffer of the pool with this data in it; null when it was not wanted any more. */
  buffer(
    kind: BufferKind,
    data: ArrayBuffer | ArrayBufferView,
    wanted?: () => boolean,
  ): Promise<PooledBuffer | null>;
  /** Bytes per frame: large behind the loading screen, small while the player looks. */
  bytesPerFrame: number;
  /** One slice; once per frame, between frames of Babylon. */
  step(): void;
  /** Tasks that wait or run. */
  waiting(): number;
  dispose(): void;
}

/** A frame spends at most this long on uploads, ms: drivers differ more than sizes do. */
const FRAME_MS = 2.5;
/** Without a render loop (hidden tab, frozen page) the queue goes on by itself after this, ms. */
const IDLE_MS = 150;

interface Waiting {
  task: UploadTask;
  wanted: () => boolean;
  finish(done: boolean): void;
}

const ALWAYS = (): boolean => true;

/** Fills a buffer that has the room. */
export function bufferTask(
  gl: WebGL2RenderingContext,
  { buffer, kind }: PooledBuffer,
  data: ArrayBuffer | ArrayBufferView,
): UploadTask {
  const bytes = ArrayBuffer.isView(data)
    ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
    : new Uint8Array(data);
  let sent = 0;
  return {
    get done() {
      return sent >= bytes.length;
    },
    step(allowed) {
      const length = Math.min(allowed, bytes.length - sent);
      const target = bufferTarget(gl, kind);
      gl.bindVertexArray(null);
      gl.bindBuffer(target, buffer);
      gl.bufferSubData(target, sent, bytes, sent, length);
      gl.bindBuffer(target, null);
      sent += length;
      return length;
    },
  };
}

export function createUploadQueue(
  gl: WebGL2RenderingContext,
  pool: BufferPool,
  raw: RawGl,
  bytesPerFrame: number,
  graphicsLost?: AbortSignal,
): UploadQueue {
  const waiting: Waiting[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  /** Returns the bytes sent. */
  function slice(bytes: number): number {
    const until = performance.now() + FRAME_MS;
    let sent = 0;
    while (waiting.length && sent < bytes && performance.now() < until) {
      const entry = waiting[0]!;
      const { task } = entry;
      if (!task.done && entry.wanted()) {
        const now = task.step(bytes - sent);
        if (now <= 0) break;
        sent += now;
        if (!task.done) continue;
      }
      waiting.shift();
      entry.finish(task.done);
    }
    return sent;
  }

  function step(): void {
    pool.nextFrame();
    if (timer) clearTimeout(timer);
    timer = null;
    if (!waiting.length || disposed) return;
    raw(() => slice(queue.bytesPerFrame));
    keepGoing();
  }
  function keepGoing(): void {
    if (waiting.length && !timer && !disposed) timer = setTimeout(step, IDLE_MS);
  }

  const queue: UploadQueue = {
    bytesPerFrame,
    run(task, wanted = ALWAYS) {
      if (disposed) return Promise.resolve(false);
      return new Promise(resolve => {
        waiting.push({ task, wanted, finish: resolve });
        keepGoing();
      });
    },
    async buffer(kind, data, wanted) {
      if (disposed) return null;
      const item = timed('new buffer', () =>
        raw(() => {
          gl.bindVertexArray(null);
          const taken = pool.take(kind, data.byteLength);
          gl.bindBuffer(bufferTarget(gl, kind), null);
          return taken;
        }),
      );
      if (await queue.run(bufferTask(gl, item, data), wanted)) return disposed ? null : item;
      if (!disposed) pool.give(item);
      return null;
    },
    step,
    waiting: () => waiting.length,
    dispose() {
      if (disposed) return;
      disposed = true;
      graphicsLost?.removeEventListener('abort', queue.dispose);
      if (timer) clearTimeout(timer);
      for (const { finish } of waiting.splice(0)) finish(false);
    },
  };
  // A hidden page still has an idle timer. Never send another slice to a recycled context.
  if (graphicsLost?.aborted) queue.dispose();
  else graphicsLost?.addEventListener('abort', queue.dispose, { once: true });
  return queue;
}
