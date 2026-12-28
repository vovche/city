// Buffers and textures of the layer of things.
import { VERTEX_BYTES, type ThingLibrary } from './library-types';
import type { ThingRuns } from './thing-select';
import { FIRSTS_WIDTH, LIST_WIDTH, THING_ATTRIBUTE } from './thing-shaders';
import { LINE_THINGS as RECORDS_PER_LINE, RECORD_TEXELS, type ThingStore } from './thing-store';

/** Largest piece handed to the GPU at once. */
const SLICE_BYTES = 1 << 19;

function fill(gl: WebGL2RenderingContext, target: number, data: ArrayBufferView): void {
  gl.bufferData(target, data.byteLength, gl.STATIC_DRAW);
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  for (let at = 0; at < bytes.length; at += SLICE_BYTES)
    gl.bufferSubData(target, at, bytes, at, Math.min(SLICE_BYTES, bytes.length - at));
}

export interface LibraryBuffers {
  readonly vertices: WebGLVertexArrayObject;
  readonly bytes: number;
  dispose(): void;
}

export function createLibraryBuffers(
  gl: WebGL2RenderingContext,
  { vertices, indices }: ThingLibrary,
): LibraryBuffers {
  const array = gl.createVertexArray();
  const corners = gl.createBuffer();
  const order = gl.createBuffer();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  fill(gl, gl.ARRAY_BUFFER, new Uint8Array(vertices));
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
  fill(gl, gl.ELEMENT_ARRAY_BUFFER, indices);
  for (const [place, size, type, normalised, offset] of [
    [THING_ATTRIBUTE.place, 4, gl.SHORT, false, 0],
    [THING_ATTRIBUTE.normal, 2, gl.BYTE, true, 8],
    [THING_ATTRIBUTE.more, 2, gl.UNSIGNED_BYTE, true, 10],
    [THING_ATTRIBUTE.uv, 2, gl.SHORT, true, 12],
  ] as const) {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, type, normalised, VERTEX_BYTES, offset);
  }
  gl.bindVertexArray(null);
  return {
    vertices: array,
    bytes: vertices.byteLength + indices.byteLength,
    dispose() {
      gl.deleteVertexArray(array);
      gl.deleteBuffer(corners);
      gl.deleteBuffer(order);
    },
  };
}

function table(gl: WebGL2RenderingContext, format: number, width: number, height: number) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  return texture;
}

export const recordLines = (capacity: number): number => Math.ceil(capacity / RECORDS_PER_LINE);

export const createRecordTexture = (gl: WebGL2RenderingContext, capacity: number): WebGLTexture =>
  table(gl, gl.RGBA32F, RECORDS_PER_LINE * RECORD_TEXELS, recordLines(capacity));

const LINE_FLOATS = RECORDS_PER_LINE * RECORD_TEXELS * 4;

/** Sends the lines that have changed to the bound texture. */
export function sendRecords(gl: WebGL2RenderingContext, { dirty, records }: ThingStore): void {
  for (const line of dirty)
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      line,
      RECORDS_PER_LINE * RECORD_TEXELS,
      1,
      gl.RGBA,
      gl.FLOAT,
      records,
      line * LINE_FLOATS,
    );
  dirty.clear();
}

/** The list of a view and where its runs begin. */
export interface ListTextures {
  readonly list: WebGLTexture;
  readonly firsts: WebGLTexture;
}

export const createListTextures = (gl: WebGL2RenderingContext, capacity: number): ListTextures => ({
  list: table(gl, gl.R32UI, LIST_WIDTH, Math.ceil(capacity / LIST_WIDTH)),
  firsts: table(gl, gl.R32UI, FIRSTS_WIDTH, 1),
});

const firstsRow = new Uint32Array(FIRSTS_WIDTH);

/** Bind both textures for every draw, and fill them when the selected list changed. */
export function sendList(
  gl: WebGL2RenderingContext,
  { list, firsts }: ListTextures,
  runs: ThingRuns,
  units: { list: number; firsts: number },
  update: boolean,
): void {
  gl.activeTexture(gl.TEXTURE0 + units.list);
  gl.bindTexture(gl.TEXTURE_2D, list);
  if (update) {
    const lines = Math.ceil(runs.things / LIST_WIDTH);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      LIST_WIDTH,
      lines,
      gl.RED_INTEGER,
      gl.UNSIGNED_INT,
      runs.list,
    );
    for (let i = 0; i < runs.runs; i++) firstsRow[i] = runs.firsts[i]!;
  }
  gl.activeTexture(gl.TEXTURE0 + units.firsts);
  gl.bindTexture(gl.TEXTURE_2D, firsts);
  if (!update) return;
  gl.texSubImage2D(
    gl.TEXTURE_2D,
    0,
    0,
    0,
    FIRSTS_WIDTH,
    1,
    gl.RED_INTEGER,
    gl.UNSIGNED_INT,
    firstsRow,
  );
}
