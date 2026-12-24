// Draws what broke off with the shaders of the walls: all bodies lie in one buffer and each has a
// row of numbers that says where it is, so a frame of flight uploads poses and no corners. Every
// buffer and program exists before the first crash.
import type { DebrisBody } from '../../../destruction/prop-stage';
import { VERTEX } from '../../../destruction/shards';
import { createLateProgram, type CityContext, type CityLayer } from '../city-layer';
import type { GlProgram } from '../gl-program';
import { LOOSE, LOOSE_BYTES } from '../loose-format';
import { ATTRIBUTE, DEPTH_FRAGMENT, LOOSE_POSES, PAGE_VERTEX } from '../shaders/page-vertex';
import { WALL_FRAGMENT } from '../shaders/wall-fragment';
import { UNIT } from '../texture-units';
import { writeLoose, type LooseLook } from './loose-shards';

/** Corners a body has on average; a fence plank has about twelve, a bus shelter 400 in 12. */
const CORNERS_PER_BODY = 128;
const PLACE_BYTES = LOOSE.normal;
const SURFACE_BYTES = LOOSE_BYTES - PLACE_BYTES;
const POSE_FLOATS = 12;
/** While something still tumbles, the shadows of what came to rest wait at most this long, s. */
const SHADOW_WAIT_S = 0.6;

interface Slot {
  /** Number of the body: its row of poses. */
  number: number;
  first: number;
  count: number;
  sleeping: boolean;
  /** Its shadow is in the sun map. */
  inMap: boolean;
  /** Its corners are not on the GPU yet. */
  fresh: boolean;
}

interface MultiDrawArrays {
  multiDrawArraysWEBGL(
    mode: number,
    firsts: Int32Array,
    firstsOffset: number,
    counts: Int32Array,
    countsOffset: number,
    drawCount: number,
  ): void;
}

export interface DebrisLayer extends CityLayer {
  /** The bodies from now on; `repacked` when some came or went. */
  show(bodies: readonly DebrisBody[], repacked: boolean): void;
  readonly stats: { bodies: number; corners: number; sunMaps: number; slowestUploadMs: number };
}

export interface DebrisLayerOptions {
  /** Bodies alive at once. */
  bodies: number;
  /** The near sun map is out of date. */
  refreshSun(): void;
}

export function createDebrisLayer(context: CityContext, options: DebrisLayerOptions): DebrisLayer {
  const { gl } = context;
  const bodies = Math.min(LOOSE_POSES, options.bodies);
  const capacity = bodies * CORNERS_PER_BODY;
  const multi = (gl as { getExtension(name: string): unknown }).getExtension(
    'WEBGL_multi_draw',
  ) as MultiDrawArrays | null;
  const colour = createLateProgram(context, {
    name: 'debris',
    vertex: PAGE_VERTEX,
    fragment: WALL_FRAGMENT,
    defines: ['SUN_MAP', 'CUT', 'LOOSE'],
  });
  const depth = createLateProgram(context, {
    name: 'debris depth',
    vertex: PAGE_VERTEX,
    fragment: DEPTH_FRAGMENT,
    defines: ['DEPTH_ONLY', 'LOOSE'],
  });
  let linked = false;

  const places = new Int16Array(capacity * 4);
  const surface = new ArrayBuffer(capacity * SURFACE_BYTES);
  const surfaceBytes = new Uint8Array(surface);
  const poses = new Float32Array(LOOSE_POSES * POSE_FLOATS);
  const vertices = gl.createVertexArray();
  const corners = gl.createBuffer();
  gl.bindVertexArray(vertices);
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, capacity * LOOSE_BYTES, gl.DYNAMIC_DRAW);
  const run = capacity * PLACE_BYTES;
  const attributes = [
    [ATTRIBUTE.place, 4, gl.SHORT, false, PLACE_BYTES, 0],
    [ATTRIBUTE.normal, 2, gl.BYTE, true, SURFACE_BYTES, run],
    [ATTRIBUTE.foot, 2, gl.UNSIGNED_BYTE, true, SURFACE_BYTES, run + 2],
    [ATTRIBUTE.uv, 2, gl.FLOAT, false, SURFACE_BYTES, run + 4],
    [ATTRIBUTE.more, 4, gl.UNSIGNED_BYTE, true, SURFACE_BYTES, run + 12],
  ] as const;
  for (const [place, size, type, unit, stride, offset] of attributes) {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, type, unit, stride, offset);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  const block = gl.createBuffer();
  // The frame block of the town takes the last binding.
  const binding = context.frame.binding - 1;
  gl.bindBuffer(gl.UNIFORM_BUFFER, block);
  gl.bufferData(gl.UNIFORM_BUFFER, poses.byteLength, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.UNIFORM_BUFFER, null);

  const slots = new Map<DebrisBody, Slot>();
  const firsts = new Int32Array(LOOSE_POSES);
  const counts = new Int32Array(LOOSE_POSES);
  /** Rows of the look table that belong to the debris, by look: tiles free theirs with the page. */
  const rows = new Map<string, number>();
  let moved = false;
  let waitingSince = -1;
  const stats = { bodies: 0, corners: 0, sunMaps: 0, slowestUploadMs: 0 };

  /** First place with room for `count` corners, or -1. */
  function findRoom(count: number): number {
    const taken = [...slots.values()].sort((a, b) => a.first - b.first);
    let at = 0;
    for (const { first, count: length } of taken) {
      if (first - at >= count) return at;
      at = Math.max(at, first + length);
    }
    return capacity - at >= count ? at : -1;
  }

  function freeNumber(): number {
    const taken = new Set([...slots.values()].map(({ number }) => number));
    for (let n = 0; n < bodies; n++) if (!taken.has(n)) return n;
    return -1;
  }

  function refreshLater(now: number): void {
    if (waitingSince < 0) waitingSince = now;
  }

  function follow(shown: readonly DebrisBody[], now: number): void {
    const alive = new Set(shown);
    for (const [body, slot] of slots)
      if (!alive.has(body)) {
        slots.delete(body);
        if (slot.inMap) refreshLater(now);
      }
    for (const body of shown) {
      if (slots.has(body)) continue;
      const count = body.shards.reduce((sum, { vertices: v }) => sum + v.length / VERTEX, 0);
      const first = findRoom(count);
      const number = freeNumber();
      // No room: the piece is missed by nobody in a heap of this size.
      if (first < 0 || number < 0) continue;
      slots.set(body, { number, first, count, sleeping: false, inMap: false, fresh: true });
    }
  }

  function rowOf({ look }: LooseLook): number {
    const key = JSON.stringify(look);
    let row = rows.get(key);
    if (row === undefined) {
      gl.activeTexture(gl.TEXTURE0 + UNIT.uLooks);
      rows.set(key, (row = context.looks.add([look])));
    }
    return row;
  }

  function uploadCorners(): void {
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    for (const [body, slot] of slots) {
      if (!slot.fresh) continue;
      slot.fresh = false;
      let at = slot.first;
      for (const { of, vertices: v } of body.shards) {
        const look = of as LooseLook;
        writeLoose({ places, surface }, at, v, rowOf(look), look.flags, slot.number);
        at += v.length / VERTEX;
      }
      const { first, count } = slot;
      gl.bufferSubData(gl.ARRAY_BUFFER, first * PLACE_BYTES, places, first * 4, count * 4);
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        run + first * SURFACE_BYTES,
        surfaceBytes,
        first * SURFACE_BYTES,
        count * SURFACE_BYTES,
      );
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  function uploadPoses(): void {
    let last = 0;
    for (const [{ r, x, y, z }, { number }] of slots) {
      const o = number * POSE_FLOATS;
      for (let row = 0; row < 3; row++)
        for (let k = 0; k < 3; k++) poses[o + row * 4 + k] = r[row * 3 + k]!;
      poses[o + 3] = x;
      poses[o + 7] = y;
      poses[o + 11] = z;
      last = Math.max(last, o + POSE_FLOATS);
    }
    gl.bindBuffer(gl.UNIFORM_BUFFER, block);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, poses, 0, last);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
  }

  function upload(): void {
    if (!moved) return;
    moved = false;
    const started = performance.now();
    uploadCorners();
    uploadPoses();
    stats.slowestUploadMs = Math.max(stats.slowestUploadMs, performance.now() - started);
  }

  function submit(program: GlProgram, eye: ArrayLike<number>, onlyStill: boolean): void {
    let length = 0;
    for (const slot of slots.values()) {
      if (onlyStill) slot.inMap = slot.sleeping;
      if (slot.fresh || (onlyStill && !slot.sleeping)) continue;
      firsts[length] = slot.first;
      counts[length++] = slot.count;
    }
    if (!length) return;
    gl.useProgram(program.program);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, binding, block);
    gl.uniform4f(program.uniform('uPage'), -eye[0]!, -eye[1]!, -eye[2]!, 0);
    gl.bindVertexArray(vertices);
    if (multi) multi.multiDrawArraysWEBGL(gl.TRIANGLES, firsts, 0, counts, 0, length);
    else for (let i = 0; i < length; i++) gl.drawArrays(gl.TRIANGLES, firsts[i]!, counts[i]!);
  }

  return {
    stats,
    ready() {
      if (linked) return true;
      if (![colour, depth].map(program => program.ready()).every(Boolean)) return false;
      for (const { program } of [colour, depth])
        gl.uniformBlockBinding(program, gl.getUniformBlockIndex(program, 'LoosePoses'), binding);
      return (linked = true);
    },
    show(shown, repacked) {
      const now = performance.now() / 1000;
      if (repacked) follow(shown, now);
      moved = true;
      let awake = false;
      let corner = 0;
      for (const [body, slot] of slots) {
        slot.sleeping = body.sleeping;
        awake ||= !body.sleeping;
        corner += slot.count;
        if (slot.inMap !== slot.sleeping) refreshLater(now);
      }
      stats.bodies = slots.size;
      stats.corners = corner;
      if (waitingSince < 0 || (awake && now - waitingSince < SHADOW_WAIT_S)) return;
      waitingSince = -1;
      stats.sunMaps++;
      options.refreshSun();
    },
    prepare: upload,
    draw: view => submit(colour, view.eye, false),
    drawDepth(view) {
      upload();
      submit(depth, view.eye, true);
    },
    dispose() {
      for (const row of rows.values()) context.looks.remove(row, 1);
      if (linked) for (const { program } of [colour, depth]) gl.deleteProgram(program);
      gl.deleteVertexArray(vertices);
      gl.deleteBuffer(corners);
      gl.deleteBuffer(block);
      slots.clear();
    },
  };
}
