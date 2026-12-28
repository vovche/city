// Draws the things of yards and streets with one multi-draw, and the same into the near sun map.
import { createCityProgram, type CityContext, type CityLayer, type SunView } from '../city-layer';
import type { GlProgram } from '../gl-program';
import { DEPTH_FRAGMENT } from '../shaders/page-vertex';
import type { CullView } from '../page-cull';
import { resetUnpacking } from '../gl-program';
import type { ThingLibrary } from './library-types';
import {
  createLibraryBuffers,
  createListTextures,
  createRecordTexture,
  recordLines,
  sendList,
  sendRecords,
  type ListTextures,
} from './thing-buffers';
import {
  createThingRuns,
  createThingSelector,
  type SelectLimits,
  type ThingRuns,
} from './thing-select';
import { THING_FRAGMENT, THING_UNITS, THING_VERTEX } from './thing-shaders';
import { CELL_M, createThingStore, type ThingStore } from './thing-store';

/** Things the GPU can know, and things one view can show. */
const CAPACITY = 32768;
const MOST_SEEN = 4096;
/** `reachPerMetre` of a view is the distance at which a metre covers 2.5 pixels. */
const PIXELS_PER_REACH = 2.5;
/** A thing smaller than this many pixels gets the far model; smaller than the second, none. */
const NEAR_PIXELS = { full: 60, lean: 90 } as const;
const FEWEST_PIXELS = { full: 5, lean: 8 } as const;
/** The sun map has pixels of about 10 cm: close models matter only around its middle. */
const SUN_LIMITS: SelectLimits = { near: 14, reach: Infinity, farthest: 170 };

interface InstancedMultiDraw {
  multiDrawElementsInstancedWEBGL(
    mode: number,
    counts: Int32Array,
    countsOffset: number,
    type: number,
    offsets: Int32Array,
    offsetsOffset: number,
    instances: Int32Array,
    instancesOffset: number,
    drawCount: number,
  ): void;
}

export interface ThingStats {
  things: number;
  draws: number;
  triangles: number;
  /** Things that stand anywhere. */
  known: number;
  bytes: number;
}

export interface ThingLayer extends CityLayer {
  readonly store: ThingStore;
  readonly library: ThingLibrary;
  readonly stats: ThingStats;
}

export function createThingLayer(
  context: CityContext,
  library: ThingLibrary,
  { farthest, show }: { farthest: number; show?: string | undefined },
): ThingLayer {
  const { gl, lean, raw, looks } = context;
  const { models } = library;
  const multi = (gl as { getExtension(name: string): unknown }).getExtension(
    'WEBGL_multi_draw',
  ) as InstancedMultiDraw | null;
  const counts = multi ? ['COUNTS_DRAWS'] : [];
  const make = (name: string, fragment: string, defines: string[]) =>
    createCityProgram(context, {
      name,
      vertex: THING_VERTEX,
      fragment,
      defines: [...counts, ...defines],
      units: THING_UNITS,
    });
  const lit = make('things', THING_FRAGMENT, [
    'SUN_MAP',
    ...(show ? [`SHOW_${show.toUpperCase()}`] : []),
  ]);
  const depth = make('things-depth', DEPTH_FRAGMENT, ['DEPTH_ONLY']);
  const { buffers, records, seen, sunlit, firstLook } = raw(() => ({
    buffers: createLibraryBuffers(gl, library),
    records: createRecordTexture(gl, CAPACITY),
    seen: createListTextures(gl, MOST_SEEN),
    sunlit: createListTextures(gl, MOST_SEEN),
    firstLook: looks.add(library.looks),
  }));
  const store = createThingStore(models, CAPACITY);
  const select = createThingSelector(models, store, MOST_SEEN);
  const runs = createThingRuns(models, MOST_SEEN);
  const shadows = createThingRuns(models, MOST_SEEN);
  const kind = lean ? 'lean' : 'full';
  const limits: SelectLimits = { near: 0, reach: 0, farthest };
  const stats: ThingStats = {
    things: 0,
    draws: 0,
    triangles: 0,
    known: 0,
    bytes: buffers.bytes + recordLines(CAPACITY) * 256 * 48,
  };

  function drawRuns(
    program: GlProgram,
    view: CullView,
    lists: ListTextures,
    runs: ThingRuns,
    selection: SelectLimits,
  ): void {
    const update = select(view, selection, runs);
    if (!runs.runs) return;
    gl.useProgram(program.program);
    if (update || store.dirty.size) resetUnpacking(gl);
    sendList(gl, lists, runs, { list: THING_UNITS.uList, firsts: THING_UNITS.uFirsts }, update);
    gl.activeTexture(gl.TEXTURE0 + THING_UNITS.uRecords);
    gl.bindTexture(gl.TEXTURE_2D, records);
    sendRecords(gl, store);
    const [x, y, z] = view.eye as unknown as [number, number, number];
    const cx = Math.floor(x / CELL_M);
    const cz = Math.floor(z / CELL_M);
    gl.uniform2i(program.uniform('uEyeCell'), cx, cz);
    gl.uniform3f(program.uniform('uEyePlace'), x - cx * CELL_M, y, z - cz * CELL_M);
    gl.uniform1i(program.uniform('uFirstLook'), firstLook);
    gl.bindVertexArray(buffers.vertices);
    if (multi) {
      multi.multiDrawElementsInstancedWEBGL(
        gl.TRIANGLES,
        runs.counts,
        0,
        gl.UNSIGNED_SHORT,
        runs.offsets,
        0,
        runs.instances,
        0,
        runs.runs,
      );
      return;
    }
    const run = program.uniform('uRun');
    for (let i = 0; i < runs.runs; i++) {
      gl.uniform1i(run, i);
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        runs.counts[i]!,
        gl.UNSIGNED_SHORT,
        runs.offsets[i]!,
        runs.instances[i]!,
      );
    }
  }

  return {
    store,
    library,
    stats,
    ready: () => [lit, depth].map(program => program.ready()).every(Boolean),
    draw(view) {
      const pixelsPerMetre = view.reachPerMetre * PIXELS_PER_REACH;
      limits.near = pixelsPerMetre / NEAR_PIXELS[kind];
      limits.reach = pixelsPerMetre / FEWEST_PIXELS[kind];
      drawRuns(lit, view, seen, runs, limits);
      stats.things = runs.things;
      stats.draws = multi ? Math.min(runs.runs, 1) : runs.runs;
      stats.triangles = runs.triangles;
      stats.known = store.count;
    },
    drawDepth(view: SunView) {
      drawRuns(depth, view, sunlit, shadows, SUN_LIMITS);
    },
    dispose() {
      buffers.dispose();
      for (const texture of [records, ...Object.values(seen), ...Object.values(sunlit)])
        gl.deleteTexture(texture as WebGLTexture);
      gl.deleteProgram(lit.program);
      gl.deleteProgram(depth.program);
      looks.remove(firstLook, library.looks.length);
    },
  };
}
