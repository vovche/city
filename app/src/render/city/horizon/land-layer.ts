// The land beyond the loaded tiles as one draw: triangles and pictures come from a worker, tiles
// that are shown push it down so that it never shows through them.
import type { CityContext, CityLayer } from '../city-layer';
import { resetUnpacking } from '../gl-program';
import { UNIT } from '../texture-units';
import { coverCorners, type Fineness, type HeightGrid, type LandGrid } from './land-grid';
import { LAND_ROOT } from './land-files';
import { createLandPrograms } from './land-programs';
import { ATTRIBUTE } from './land-shaders';
import type { LandReply, LandRequest } from './land-worker';

const CORNER_BYTES = 16;
/** Rows of a picture that go to the GPU in one frame: 0.5 MB of 2048 pixels. */
const SLICE_ROWS = 64;
const ANISOTROPY = 8;
/** Levels of the picture that are as coarse as the grid, by the side of the picture. */
const CORNER_LEVEL: Readonly<Record<Fineness, number>> = { fine: 3.4, coarse: 3.6 };
/** Mean of the land around the town, until the pictures are there; alpha: open land. */
const PLAIN = Uint8Array.of(88, 94, 58, 128);

export interface LandLayerOptions {
  context: CityContext;
  graphicsLost: AbortSignal;
  region: HeightGrid;
  city: HeightGrid | null;
  /** End of the single trees in the town and outside it, m (hand-over.ts). */
  woodsFrom: readonly [town: number, region: number];
  /** Paints it pink: whatever shows is not covered. */
  pink: boolean;
  /** Loaded survey tile rectangles excluded from the visual fallback land. */
  cutouts?(): Float32Array;
  /** Hands the pictures to the ground of the tiles. */
  show(texture: WebGLTexture): void;
  /** The land has its shape and its colours. */
  onReady(): void;
  onProblem(message: string): void;
}

export interface LandLayer extends CityLayer {
  /** A tile over this rectangle was shown (1) or taken away (-1). */
  cover(bounds: readonly [number, number, number, number], change: 1 | -1): void;
  /** Bytes on the GPU. */
  readonly bytes: number;
}

export function createLandLayer(options: LandLayerOptions): LandLayer {
  const { context, graphicsLost, region, city, woodsFrom, show, onReady, onProblem } = options;
  const { gl, raw, lean } = context;
  const fineness: Fineness = lean ? 'coarse' : 'fine';
  const size = lean ? 1024 : 2048;
  const programs = createLandPrograms(options);
  const early: { bounds: readonly [number, number, number, number]; change: 1 | -1 }[] = [];
  let grid: Pick<LandGrid, 'lines'> | null = null;
  let covered: Uint8Array | null = null;
  let isStale = false;
  let count = 0;
  let bytes = 0;
  let disposed = false;
  let vertices: WebGLVertexArrayObject | null = null;
  const buffers: WebGLBuffer[] = [];

  /** Both layers with one colour, or the whole pyramid for the pictures. */
  function createPictures(side: number): WebGLTexture {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    const levels = Math.log2(side) + 1;
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.SRGB8_ALPHA8, side, side, 2);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // Beyond the known country it goes on in mirror image.
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp)
      gl.texParameterf(
        gl.TEXTURE_2D_ARRAY,
        sharp.TEXTURE_MAX_ANISOTROPY_EXT,
        lean ? ANISOTROPY / 4 : ANISOTROPY,
      );
    return texture;
  }
  const writeRows = (at: number, layer: number, side: number, rows: number, data: Uint8Array) =>
    gl.texSubImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      0,
      at,
      layer,
      side,
      rows,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      data,
    );
  let pictures = raw(() => {
    const texture = createPictures(1);
    resetUnpacking(gl);
    for (const layer of [0, 1]) writeRows(0, layer, 1, 1, PLAIN);
    return texture;
  });
  show(pictures);

  function buffer(target: number, data: ArrayBufferView, usage: number): WebGLBuffer {
    const made = gl.createBuffer();
    gl.bindBuffer(target, made);
    gl.bufferData(target, data, usage);
    buffers.push(made);
    bytes += data.byteLength;
    return made;
  }

  function takeGrid({ corners, normals, indices, lines }: LandGrid): void {
    covered = new Uint8Array(lines.length * lines.length);
    grid = { lines };
    for (const { bounds, change } of early) coverCorners(covered, lines, bounds, change);
    early.length = 0;
    vertices = gl.createVertexArray();
    gl.bindVertexArray(vertices);
    buffer(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(ATTRIBUTE.corner);
    gl.vertexAttribPointer(ATTRIBUTE.corner, 4, gl.FLOAT, false, CORNER_BYTES, 0);
    buffer(gl.ARRAY_BUFFER, normals, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(ATTRIBUTE.normal);
    gl.vertexAttribPointer(ATTRIBUTE.normal, 4, gl.BYTE, true, 4, 0);
    buffer(gl.ARRAY_BUFFER, covered, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(ATTRIBUTE.covered);
    gl.vertexAttribPointer(ATTRIBUTE.covered, 1, gl.UNSIGNED_BYTE, false, 1, 0);
    buffer(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    count = indices.length;
  }

  const worker = new Worker(new URL('./land-worker.ts', import.meta.url), { type: 'module' });
  const fresh = raw(() => createPictures(size));
  // The pictures upload in series. Release the waiting one even if frames stop in a hidden tab.
  let cancelFrame: (() => void) | undefined;
  async function takePicture(layer: number, pixels: Uint8Array): Promise<void> {
    const row = size * 4;
    for (let y = 0; y < size; y += SLICE_ROWS) {
      if (disposed) return;
      raw(() => {
        resetUnpacking(gl);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, fresh);
        writeRows(y, layer, size, SLICE_ROWS, pixels.subarray(y * row, (y + SLICE_ROWS) * row));
      });
      await new Promise<void>(done => {
        const handle = requestAnimationFrame(() => done());
        cancelFrame = () => {
          cancelAnimationFrame(handle);
          done();
        };
      });
      cancelFrame = undefined;
    }
  }
  let uploads = Promise.resolve();
  let layersLeft = 2;
  worker.onmessage = ({ data }: MessageEvent<LandReply>) => {
    if (disposed) return;
    if ('error' in data) return onProblem(`Далекі краєвиди: ${data.error}`);
    if ('grid' in data) return void raw(() => takeGrid(data.grid));
    uploads = uploads
      .then(() => takePicture(data.layer, data.pixels))
      .then(() => {
        if (disposed || --layersLeft) return;
        worker.terminate();
        raw(() => {
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, fresh);
          gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
          gl.deleteTexture(pictures);
        });
        pictures = fresh;
        bytes += size * size * 4 * 2 * (4 / 3);
        show(pictures);
        onReady();
      });
  };
  worker.onerror = () => {
    if (!disposed) onProblem('Далекі краєвиди не завантажились');
  };
  function stop(): void {
    disposed = true;
    worker.terminate();
    cancelFrame?.();
  }
  graphicsLost.addEventListener('abort', stop, { once: true });
  worker.postMessage({ region, city, fineness, root: LAND_ROOT, size } satisfies LandRequest);

  return {
    ready: () => !disposed && programs.ready() && vertices !== null,
    // After everything solid: most of it lies behind tiles and costs only its depth test.
    drawLate() {
      const program = programs.bind(pictures === fresh);
      gl.bindVertexArray(vertices);
      if (isStale) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[2]!);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, covered!);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        isStale = false;
      }
      gl.activeTexture(gl.TEXTURE0 + UNIT.uLandMap);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, pictures);
      gl.uniform3f(program.uniform('uWoods'), ...woodsFrom, CORNER_LEVEL[fineness]);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
    },
    cover(bounds, change) {
      if (!grid || !covered) return void early.push({ bounds, change });
      coverCorners(covered, grid.lines, bounds, change);
      isStale = true;
    },
    get bytes() {
      return bytes;
    },
    dispose() {
      if (disposed) return;
      graphicsLost.removeEventListener('abort', stop);
      stop();
      if (vertices) gl.deleteVertexArray(vertices);
      for (const made of buffers) gl.deleteBuffer(made);
      gl.deleteTexture(pictures);
      if (pictures !== fresh) gl.deleteTexture(fresh);
      programs.dispose();
    },
  };
}
