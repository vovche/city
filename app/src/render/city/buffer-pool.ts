// GPU buffers that are used again: a tile swap must not create and destroy megabytes each time.

/** Sizes per doubling. More sizes waste less, fewer sizes match more often. */
const STEPS_PER_DOUBLING = 4;
const SMALLEST_BYTES = 64 * 1024;
/** A freed buffer may still be read by frames on their way to the screen. */
const REST_FRAMES = 4;

/** Bytes a buffer gets for `bytes` of data: at most a quarter more. */
export function roomFor(bytes: number): number {
  if (bytes <= SMALLEST_BYTES) return SMALLEST_BYTES;
  const floor = 2 ** Math.floor(Math.log2(bytes));
  const step = floor / STEPS_PER_DOUBLING;
  return Math.ceil(bytes / step) * step;
}

export type BufferKind = 'vertices' | 'indices';

export interface PooledBuffer {
  readonly buffer: WebGLBuffer;
  readonly kind: BufferKind;
  readonly room: number;
}

export interface BufferPool {
  /** With at least `bytes` of room; what it holds is undefined. Leaves the target bound to it. */
  take(kind: BufferKind, bytes: number): PooledBuffer;
  give(buffer: PooledBuffer): void;
  /** Counts the frames that freed buffers rest. */
  nextFrame(): void;
  /** Bytes of the buffers that wait for use. */
  spareBytes(): number;
  dispose(): void;
}

export const bufferTarget = (gl: WebGL2RenderingContext, kind: BufferKind): number =>
  kind === 'vertices' ? gl.ARRAY_BUFFER : gl.ELEMENT_ARRAY_BUFFER;

/** `keepBytes`: more than that is given back to the driver, oldest first. */
export function createBufferPool(gl: WebGL2RenderingContext, keepBytes: number): BufferPool {
  const spare: { item: PooledBuffer; since: number }[] = [];
  let frame = 0;
  let bytes = 0;
  return {
    take(kind, wanted) {
      const room = roomFor(wanted);
      const at = spare.findIndex(
        ({ item, since }) =>
          item.kind === kind && item.room === room && frame - since >= REST_FRAMES,
      );
      const target = bufferTarget(gl, kind);
      if (at >= 0) {
        const { item } = spare.splice(at, 1)[0]!;
        bytes -= room;
        gl.bindBuffer(target, item.buffer);
        return item;
      }
      const buffer = gl.createBuffer();
      gl.bindBuffer(target, buffer);
      gl.bufferData(target, room, gl.STATIC_DRAW);
      return { buffer, kind, room };
    },
    give(item) {
      spare.push({ item, since: frame });
      bytes += item.room;
      while (bytes > keepBytes) {
        const { item: oldest } = spare.shift()!;
        bytes -= oldest.room;
        gl.deleteBuffer(oldest.buffer);
      }
    },
    nextFrame: () => void frame++,
    spareBytes: () => bytes,
    dispose() {
      for (const { item } of spare.splice(0)) gl.deleteBuffer(item.buffer);
      bytes = 0;
    },
  };
}
