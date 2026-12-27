// Two shared meshes for the whole town. Refresh the short list near the camera on
// tile changes and movement, not per frame. The same geometry casts real shadows.
import { createCityProgram, type CityContext, type CityLayer } from '../city-layer';
import type { PassStats } from '../city-pass';
import type { GlProgram } from '../gl-program';
import type { PageStore } from '../page-store';
import { DEPTH_FRAGMENT } from '../shaders/page-vertex';
import { FRAME_FLOATS, isOpening } from './kit-faces';
import { casing, eaves, MODEL_FLOATS } from './trim-models';
import { TRIM_FRAGMENT, TRIM_VERTEX } from './trim-shaders';

const REACH_M = 54;
const BACK_MARGIN_M = 0.6;
const REFILL_M = 2;
const MOST = 512;
const ROW_BYTES = FRAME_FLOATS * 4;

export function createTrimLayer(
  context: CityContext,
  store: PageStore,
  stats: PassStats,
): CityLayer {
  const { gl, raw } = context;
  const lit = createCityProgram(context, {
    name: 'stonework',
    vertex: TRIM_VERTEX,
    fragment: TRIM_FRAGMENT,
    defines: ['SUN_MAP'],
  });
  const depth = createCityProgram(context, {
    name: 'stonework depth',
    vertex: TRIM_VERTEX,
    fragment: DEPTH_FRAGMENT,
    defines: ['DEPTH_ONLY'],
  });
  const batches = raw(() =>
    [casing(), eaves()].map(({ vertices, indices }) => {
      const vao = gl.createVertexArray();
      const model = gl.createBuffer(),
        order = gl.createBuffer(),
        instances = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, model);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      let offset = 0;
      for (const [index, width] of [2, 3, 3, 3].entries()) {
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index, width, gl.FLOAT, false, MODEL_FLOATS * 4, offset);
        offset += width * 4;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      gl.bufferData(gl.ARRAY_BUFFER, MOST * ROW_BYTES, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 2; i++) {
        gl.enableVertexAttribArray(4 + i);
        gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, ROW_BYTES, i * 16);
        gl.vertexAttribDivisor(4 + i, 1);
      }
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      return {
        model,
        order,
        instances,
        vao,
        indices: indices.length,
        bytes: vertices.byteLength + indices.byteLength + MOST * ROW_BYTES,
        rows: new Float32Array(MOST * FRAME_FLOATS),
        used: 0,
      };
    }),
  );
  const release = context.memory.add(
    'layers',
    'карнизи та вікна',
    () => batches[0]!.bytes + batches[1]!.bytes,
  );
  let x = 0,
    y = 0,
    z = 0,
    revision = -1;
  function fill(eye: Float64Array) {
    const dx = eye[0]! - x,
      dy = eye[1]! - y,
      dz = eye[2]! - z;
    if (revision === store.revision && dx * dx + dy * dy + dz * dz < REFILL_M * REFILL_M) return;
    revision = store.revision;
    x = eye[0]!;
    y = eye[1]!;
    z = eye[2]!;
    for (const batch of batches) batch.used = 0;
    for (const page of store.shown.values()) {
      const a = page.trim;
      if (!a) continue;
      const box = page.box;
      const bx = Math.max(box[0]! - x, 0, x - box[3]!),
        bz = Math.max(box[2]! - z, 0, z - box[5]!);
      if (bx * bx + bz * bz > REACH_M * REACH_M) continue;
      for (let i = 0; i < a.length; i += FRAME_FLOATS) {
        const dx = a[i]! - x,
          dy = a[i + 1]! + a[i + 7]! * 0.5 - y,
          dz = a[i + 2]! - z;
        const reach = REACH_M + a[i + 6]! * 0.5;
        if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
        // A wall hides its outside from the back. Keep the whole end of a cornice
        // through a grazing turn and until the next movement refresh.
        const side = dx * a[i + 5]! - dz * a[i + 4]!;
        if (side < -REFILL_M - BACK_MARGIN_M) continue;
        const batch = batches[isOpening(a[i + 3]!) ? 0 : 1]!;
        if (batch.used === MOST) continue;
        const to = batch.used++ * FRAME_FLOATS;
        for (let n = 0; n < FRAME_FLOATS; n++) batch.rows[to + n] = a[i + n]!;
      }
    }
    for (const b of batches)
      if (b.used) {
        gl.bindBuffer(gl.ARRAY_BUFFER, b.instances);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.rows, 0, b.used * FRAME_FLOATS);
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  function draw(program: GlProgram, eye: Float64Array, measure = false) {
    fill(eye);
    if (!batches[0]!.used && !batches[1]!.used) return;
    gl.useProgram(program.program);
    for (const b of batches) {
      if (!b.used) continue;
      gl.bindVertexArray(b.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, b.indices, gl.UNSIGNED_SHORT, 0, b.used);
      if (measure) {
        stats.draws++;
        stats.runs++;
        stats.triangles += (b.used * b.indices) / 3;
      }
    }
    gl.bindVertexArray(null);
  }
  return {
    ready: () => lit.ready() && depth.ready(),
    draw: view => draw(lit, view.eye, true),
    drawDepth: view => draw(depth, view.eye),
    drawReflection: view => draw(lit, view.eye),
    dispose() {
      for (const b of batches) {
        gl.deleteVertexArray(b.vao);
        gl.deleteBuffer(b.model);
        gl.deleteBuffer(b.order);
        gl.deleteBuffer(b.instances);
      }
      gl.deleteProgram(lit.program);
      gl.deleteProgram(depth.program);
      release();
    },
  };
}
