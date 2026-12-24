// Everything the shaders read about the models: one vertex and one index buffer for all of them,
// their rows, their pictures. Models come in while the game runs; the buffers grow by copying.
import type { CityContext } from '../city/city-layer';
import { CAR_ATTRIBUTE, CAR_VERTEX_BYTES, MODEL_ROWS, MODEL_TEXEL, ROW_FLOATS } from './car-format';
import { levelStart } from './car-levels';
import type { PackedCar } from './car-pack';
import type { SheetCell } from './car-sheet';

const INDEX_BYTES = 4;

export interface StockLevel {
  /** In bytes and in indices, as the draw calls want them. */
  offset: number;
  count: number;
  solid: number;
  row: number;
}

export interface StockModel {
  readonly id: string;
  readonly row: number;
  readonly levels: StockLevel[];
  /** Distance from which each level is fine enough (car-levels.ts). */
  readonly starts: Float32Array;
  readonly shape: Float32Array;
}

export interface CarStock {
  readonly vertices: WebGLVertexArrayObject;
  /** Rows of all models, ready to be copied to the head of the row texture. */
  readonly rows: Float32Array;
  revision: number;
  readonly bytes: number;
  find(id: string): StockModel | undefined;
  /** Inside `context.raw`. `coarse`: the silhouette that follows the last level. */
  add(car: PackedCar, coarse?: StockModel): StockModel;
  place(id: string, cell: SheetCell, side: number): void;
  dispose(): void;
}

export function createCarStock({ gl }: CityContext): CarStock {
  const models = new Map<string, StockModel>();
  const rows = new Float32Array(MODEL_ROWS * ROW_FLOATS);
  const vertices = gl.createVertexArray();
  let vertexBuffer: WebGLBuffer | null = null;
  let indexBuffer: WebGLBuffer | null = null;
  let vertexBytes = 0;
  let indexBytes = 0;

  /** A longer copy of `from` with `data` behind it. */
  function longer(
    target: GLenum,
    from: WebGLBuffer | null,
    used: number,
    data: ArrayBufferView,
  ): WebGLBuffer {
    const made = gl.createBuffer();
    // WebGL lets a buffer hold indices only if that was its first use.
    gl.bindVertexArray(vertices);
    gl.bindBuffer(target, made);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, made);
    gl.bufferData(gl.COPY_WRITE_BUFFER, used + data.byteLength, gl.STATIC_DRAW);
    if (from) {
      gl.bindBuffer(gl.COPY_READ_BUFFER, from);
      gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, used);
      gl.bindBuffer(gl.COPY_READ_BUFFER, null);
      gl.deleteBuffer(from);
    }
    gl.bufferSubData(gl.COPY_WRITE_BUFFER, used, data);
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
    return made;
  }

  function bindBuffers(): void {
    gl.bindVertexArray(vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    const { place, normal, uv, tint } = CAR_ATTRIBUTE;
    for (const at of [place, normal, uv, tint]) gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(place, 4, gl.SHORT, false, CAR_VERTEX_BYTES, 0);
    gl.vertexAttribPointer(normal, 2, gl.SHORT, true, CAR_VERTEX_BYTES, 8);
    gl.vertexAttribPointer(uv, 2, gl.UNSIGNED_SHORT, true, CAR_VERTEX_BYTES, 12);
    gl.vertexAttribPointer(tint, 4, gl.UNSIGNED_BYTE, true, CAR_VERTEX_BYTES, 16);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  return {
    vertices,
    rows,
    revision: 0,
    get bytes() {
      return vertexBytes + indexBytes;
    },
    find: id => models.get(id),
    add(car, coarse) {
      const row = models.size;
      if (row >= MODEL_ROWS) throw new Error('Too many car models');
      const firstVertex = vertexBytes / CAR_VERTEX_BYTES;
      const firstIndex = indexBytes / INDEX_BYTES;
      const { indices } = car;
      for (let i = 0; i < indices.length; i++) indices[i] = indices[i]! + firstVertex;
      vertexBuffer = longer(gl.ARRAY_BUFFER, vertexBuffer, vertexBytes, car.vertices);
      indexBuffer = longer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer, indexBytes, indices);
      vertexBytes += car.vertices.byteLength;
      indexBytes += indices.byteLength;
      bindBuffers();
      const levels = car.levels.map(({ first, count, solid }) => ({
        offset: (firstIndex + first) * INDEX_BYTES,
        count,
        solid,
        row,
      }));
      if (coarse) levels.push(...coarse.levels);
      rows.set(car.row, row * ROW_FLOATS);
      const model: StockModel = {
        id: car.id,
        row,
        levels,
        starts: Float32Array.from(levels, ({ count }) => levelStart(count / 3)),
        shape: car.row,
      };
      models.set(car.id, model);
      this.revision++;
      return model;
    },
    place(id, { layer, x, y, width, height }, side) {
      const model = models.get(id);
      if (!model) return;
      const at = model.row * ROW_FLOATS;
      rows[at + MODEL_TEXEL.cabinMax * 4 + 3] = layer;
      rows.set([x / side, y / side, width / side, height / side], at + MODEL_TEXEL.picture * 4);
      this.revision++;
    },
    dispose() {
      gl.deleteVertexArray(vertices);
      gl.deleteBuffer(vertexBuffer);
      gl.deleteBuffer(indexBuffer);
    },
  };
}
