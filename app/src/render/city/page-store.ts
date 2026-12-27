// Pages on the GPU: one vertex array object each, and which of their things are hidden.
import { ATTRIBUTE } from './shaders/page-vertex';
import type { PooledBuffer, BufferPool } from './buffer-pool';
import type { RawGl } from './city-layer';
import { noteEvent } from './city-log';
import type { LookTable } from './look-table';
import type { UploadQueue } from './upload-queue';
import {
  BOX_WORDS,
  CELLS_PER_SIDE,
  FRAME_WORDS,
  POSITION_BYTES,
  SURFACE_BYTES,
  pageBytes,
  type CityPage,
  type PageThing,
} from './page-format';
import { propNumber, propRuns, type PageProps } from './page-props';

export interface StoredPage {
  readonly id: string;
  readonly variant: CityPage['variant'];
  readonly bounds: CityPage['bounds'];
  readonly middleX: number;
  readonly middleZ: number;
  readonly cellSize: number;
  readonly fineStep: number;
  /** Middles from the middle of the tile; only the used ones. */
  readonly frames: Float32Array;
  readonly ranges: Uint32Array;
  readonly boxes: Float32Array;
  /** Box around all ranges. */
  readonly box: Float32Array;
  readonly vertices: WebGLVertexArrayObject;
  readonly indexType: number;
  readonly indexBytes: 2 | 4;
  readonly firstLook: number;
  readonly things: ReadonlyMap<string, PageThing>;
  readonly props: PageProps;
  readonly trim?: Float32Array | undefined;
  readonly bytes: number;
  /** Hidden index runs as pairs [from, to), sorted; empty when everything shows. */
  holes: Uint32Array;
}

export interface PageStore {
  readonly shown: ReadonlyMap<string, StoredPage>;
  /** Grows with every change of what is shown, for caches such as the sun map. */
  readonly revision: number;
  /**
   * Uploads a page in slices, then shows it instead of the page with the same id, which stays until
   * then. `onShown` runs in the same breath as the swap. False when `wanted` said no on the way.
   */
  put(page: CityPage, wanted?: () => boolean, onShown?: () => void): Promise<boolean>;
  remove(id: string): boolean;
  /** Takes things out of the picture or puts them back, in all pages that have them. */
  setHidden(things: Iterable<string>, hidden: boolean): void;
  /** Pages that are shown, and pages on their way to the GPU. */
  bytes(): number;
  dispose(): void;
}

const NO_HOLES = new Uint32Array(0);

/** Sorted runs without gaps or overlaps between neighbours. */
export function mergeRuns(runs: (readonly [first: number, count: number])[]): Uint32Array {
  if (!runs.length) return NO_HOLES;
  const sorted = [...runs].sort((a, b) => a[0] - b[0]);
  const out: number[] = [];
  for (const [first, count] of sorted) {
    if (out.length && first <= out.at(-1)!)
      out[out.length - 1] = Math.max(out.at(-1)!, first + count);
    else out.push(first, first + count);
  }
  return Uint32Array.from(out);
}

/** One box around many. */
export function boxAround(boxes: Float32Array): Float32Array {
  const box = new Float32Array([1, 1, 1, -1, -1, -1].map(sign => sign * Infinity));
  for (let i = 0; i < boxes.length; i++) {
    const k = i % BOX_WORDS;
    box[k] = k < 3 ? Math.min(box[k]!, boxes[i]!) : Math.max(box[k]!, boxes[i]!);
  }
  return box;
}

export type PageListener = (box: ArrayLike<number>) => void;

export interface PageStoreParts {
  looks: LookTable;
  pool: BufferPool;
  uploads: UploadQueue;
  raw: RawGl;
  /** Hears the box (as BOX_WORDS) of everything that appears, goes or is hidden. */
  onChange: PageListener;
}

export function createPageStore(
  gl: WebGL2RenderingContext,
  { looks, pool, uploads, raw, onChange }: PageStoreParts,
): PageStore {
  interface Owned {
    page: StoredPage;
    buffers: PooledBuffer[];
    looks: number;
  }
  const owned = new Map<string, Owned>();
  const shown = new Map<string, StoredPage>();
  const hidden = new Set<string>();
  let revision = 0;
  let coming = 0;

  /** Records where the attributes of a page lie; its buffers are full already. */
  function assemble(page: CityPage, data: PooledBuffer, indices: PooledBuffer): Owned {
    const vertices = gl.createVertexArray();
    gl.bindVertexArray(vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER, data.buffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices.buffer);
    const surface = page.vertexCount * POSITION_BYTES;
    const attribute = (
      place: number,
      size: number,
      type: number,
      unit: boolean,
      stride: number,
      offset: number,
    ): void => {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, type, unit, stride, offset);
    };
    attribute(ATTRIBUTE.place, 4, gl.SHORT, false, POSITION_BYTES, 0);
    attribute(ATTRIBUTE.normal, 2, gl.BYTE, true, SURFACE_BYTES, surface);
    attribute(ATTRIBUTE.foot, 2, gl.UNSIGNED_BYTE, true, SURFACE_BYTES, surface + 2);
    attribute(ATTRIBUTE.uv, 2, gl.FLOAT, false, SURFACE_BYTES, surface + 4);
    attribute(ATTRIBUTE.more, 4, gl.UNSIGNED_BYTE, true, SURFACE_BYTES, surface + 12);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    const [x0, z0, x1, z1] = page.bounds;
    const middleX = (x0 + x1) / 2;
    const middleZ = (z0 + z1) / 2;
    let used = 0;
    const frames = page.frames.slice();
    for (let o = 0; o < frames.length; o += FRAME_WORDS) {
      if (!frames[o + 2]) continue;
      used = o + FRAME_WORDS;
      frames[o] = page.frames[o]! - middleX;
      frames[o + 1] = page.frames[o + 1]! - middleZ;
    }
    return {
      buffers: [data, indices],
      looks: page.looks.length,
      page: {
        id: page.id,
        variant: page.variant,
        bounds: page.bounds,
        middleX,
        middleZ,
        cellSize: (x1 - x0) / CELLS_PER_SIDE,
        fineStep: 1 / page.fineSteps,
        frames: frames.slice(0, used),
        ranges: page.ranges,
        boxes: page.boxes,
        box: boxAround(page.boxes),
        vertices,
        indexType: page.indexBytes === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT,
        indexBytes: page.indexBytes,
        firstLook: looks.add(page.looks),
        things: new Map(page.things.map(thing => [thing.id, thing])),
        props: page.props,
        trim: page.trim,
        bytes: pageBytes(page),
        holes: NO_HOLES,
      },
    };
  }

  const has = ({ things, props }: StoredPage, id: string): boolean =>
    things.has(id) || propNumber(props, id) !== undefined;

  function dig(page: StoredPage): void {
    const runs: (readonly [number, number])[] = [];
    for (const id of hidden) {
      const prop = propNumber(page.props, id);
      if (prop !== undefined) propRuns(page.props, prop, runs);
      else runs.push(...(page.things.get(id)?.runs ?? []));
    }
    page.holes = mergeRuns(runs);
  }

  function release({ page, buffers, looks: count }: Owned): void {
    gl.deleteVertexArray(page.vertices);
    for (const buffer of buffers) pool.give(buffer);
    looks.remove(page.firstLook, count);
  }

  const remove = (id: string): boolean => {
    const old = owned.get(id);
    if (!old) return false;
    owned.delete(id);
    shown.delete(id);
    release(old);
    tellAll(old.page);
    return true;
  };

  /** Everything of a page may have changed. */
  function tellAll({ bounds: [x0, z0, x1, z1] }: StoredPage): void {
    revision++;
    onChange([x0, -Infinity, z0, x1, Infinity, z1]);
  }

  return {
    shown,
    get revision() {
      return revision;
    },
    async put(page, wanted, onShown) {
      coming += pageBytes(page);
      const [data, indices] = await Promise.all([
        uploads.buffer('vertices', page.vertices, wanted),
        uploads.buffer('indices', page.indices, wanted),
      ]);
      coming -= pageBytes(page);
      if (!data || !indices || (wanted && !wanted())) {
        for (const buffer of [data, indices]) if (buffer) pool.give(buffer);
        return false;
      }
      const from = performance.now();
      raw(() => {
        const next = assemble(page, data, indices);
        dig(next.page);
        const old = owned.get(page.id);
        if (old) release(old);
        owned.set(page.id, next);
        shown.set(page.id, next.page);
        tellAll(next.page);
      });
      onShown?.();
      noteEvent(`show ${page.id} ${page.variant}`, performance.now() - from, pageBytes(page));
      return true;
    },
    remove: id => raw(() => remove(id)),
    setHidden(things, hide) {
      const changed = new Set<string>();
      for (const id of things)
        if (hide !== hidden.has(id)) {
          if (hide) hidden.add(id);
          else hidden.delete(id);
          changed.add(id);
        }
      if (!changed.size) return;
      for (const page of shown.values()) {
        if (![...changed].some(id => has(page, id))) continue;
        dig(page);
        for (const id of changed) {
          const thing = page.things.get(id);
          if (thing) onChange(thing.box);
        }
      }
      revision++;
    },
    bytes: () => [...shown.values()].reduce((sum, page) => sum + page.bytes, coming),
    dispose() {
      for (const id of [...owned.keys()]) remove(id);
    },
  };
}
