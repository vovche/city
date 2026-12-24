// Puts pictures into the layers of a texture array, compressed on the GPU while the game runs:
//   pixels -> source texture with its smaller levels -> blocks in an integer picture -> buffer ->
//   layer. Nothing comes back to JS. `press` is a generator: every `next()` is one small step.
import { createProgram, FULLSCREEN_VERTEX, resetUnpacking, type GlProgram } from '../gl-program';
import {
  arrayBytes,
  BLOCK_BYTES,
  blockLevels,
  chooseFamily,
  layerFormat,
  levelsOf,
  type BlockFamily,
  type LayerKind,
} from './block-formats';
import { encodeFragment, PLAIN_FRAGMENT } from './press-glsl';

/** Rows of blocks have this many blocks, whatever the size of the layer. */
const RUN_WIDTH = 256;
/** More pixels than this at once make a phone stutter, bytes. */
const UPLOAD_SLICE = 1 << 20;
const ANISOTROPY = 4;

export interface LayerArray {
  readonly texture: WebGLTexture;
  readonly kind: LayerKind;
  readonly side: number;
  readonly layers: number;
  readonly bytes: number;
}

/** RGBA pixels of a square picture whose side is a power of two. The press closes a bitmap. */
export interface LayerPicture {
  data: Uint8Array | ImageBitmap;
  side: number;
}

/** work: more to do. wait: the GPU is busy with the blocks and the source is free for the next one. */
export type PressStep = 'work' | 'wait';

export interface LayerPress {
  readonly family: BlockFamily;
  /** False while its programs are still linking. */
  ready(): boolean;
  createArray(kind: LayerKind, side: number, layers: number): LayerArray;
  /**
   * Fills one layer with all its levels. A smaller picture is blown up. Run inside `raw`, and begin
   * the next one only when this one waits.
   */
  press(array: LayerArray, layer: number, picture: LayerPicture): Generator<PressStep, void, void>;
  /** Frees the textures between pixels and blocks; the next `press` makes them anew. */
  rest(): void;
  dispose(): void;
}

interface Source {
  texture: WebGLTexture;
  side: number;
}

export function createLayerPress(
  gl: WebGL2RenderingContext,
  family: BlockFamily = chooseFamily(gl),
): LayerPress {
  const vertices = gl.createVertexArray();
  const programs = new Map<string, GlProgram>();
  const sources = new Map<string, Source>();
  let blocks: { texture: WebGLTexture; frame: WebGLFramebuffer; rows: number } | null = null;

  function programFor(kind: LayerKind, side: number): GlProgram {
    const key = family === 'plain' ? 'plain' : `${kind} ${side}`;
    let program = programs.get(key);
    if (!program) {
      const fragment =
        family === 'plain'
          ? PLAIN_FRAGMENT
          : encodeFragment(family, kind, blockLevels(side), RUN_WIDTH);
      program = createProgram(gl, {
        name: `press ${key}`,
        vertex: FULLSCREEN_VERTEX,
        fragment,
        units: { uSource: 0 },
      });
      programs.set(key, program);
    }
    return program;
  }

  function sourceFor(kind: LayerKind, side: number): Source {
    const key = `${kind} ${side}`;
    let source = sources.get(key);
    if (!source) {
      source = { texture: gl.createTexture(), side };
      gl.bindTexture(gl.TEXTURE_2D, source.texture);
      const format = kind === 'colour' ? gl.SRGB8_ALPHA8 : gl.RGBA8;
      gl.texStorage2D(gl.TEXTURE_2D, levelsOf(side), format, side, side);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      sources.set(key, source);
    }
    return source;
  }

  /** The integer picture the encoder draws into. */
  function blocksFor(rows: number): WebGLFramebuffer {
    if (blocks && blocks.rows >= rows) return blocks.frame;
    if (blocks) {
      gl.deleteTexture(blocks.texture);
      gl.deleteFramebuffer(blocks.frame);
    }
    blocks = { texture: gl.createTexture(), frame: gl.createFramebuffer(), rows };
    gl.bindTexture(gl.TEXTURE_2D, blocks.texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, RUN_WIDTH, rows);
    gl.bindFramebuffer(gl.FRAMEBUFFER, blocks.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, blocks.texture, 0);
    return blocks.frame;
  }

  function startDraw(program: GlProgram, source: Source): void {
    for (const state of [
      gl.DEPTH_TEST,
      gl.BLEND,
      gl.CULL_FACE,
      gl.SCISSOR_TEST,
      gl.STENCIL_TEST,
      gl.RASTERIZER_DISCARD,
    ])
      gl.disable(state);
    gl.colorMask(true, true, true, true);
    gl.useProgram(program.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, source.texture);
    gl.bindVertexArray(vertices);
  }

  function endDraw(): void {
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function uploadRows(source: Source, { data, side }: LayerPicture, from: number, rows: number) {
    resetUnpacking(gl);
    gl.bindTexture(gl.TEXTURE_2D, source.texture);
    const place = [gl.TEXTURE_2D, 0, 0, from, side, rows, gl.RGBA, gl.UNSIGNED_BYTE] as const;
    if (data instanceof Uint8Array) gl.texSubImage2D(...place, data, from * side * 4);
    else {
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, from);
      gl.texSubImage2D(...place, data);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    }
  }

  function* pressBlocks(
    array: LayerArray,
    layer: number,
    source: Source,
  ): Generator<PressStep, void, void> {
    const levels = blockLevels(array.side);
    const last = levels.at(-1)!;
    const rows = Math.ceil((last.first + 1) / RUN_WIDTH);
    const program = programFor(array.kind, array.side);
    const frame = blocksFor(rows);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, RUN_WIDTH, rows);
    startDraw(program, source);
    gl.uniform1f(program.uniform('uShift'), Math.log2(source.side / array.side));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, RUN_WIDTH * rows * BLOCK_BYTES, gl.STREAM_COPY);
    gl.pixelStorei(gl.PACK_ALIGNMENT, 4);
    gl.readPixels(0, 0, RUN_WIDTH, rows, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    endDraw();
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    yield 'wait';
    // Direct3D copies the buffer through the memory of the driver: asking before the blocks are
    // there would hold up the whole frame.
    while (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) yield 'wait';
    gl.deleteSync(sync);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, buffer);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, array.texture);
    levels.forEach(({ side, blocks: count, first }, level) =>
      gl.compressedTexSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        level,
        0,
        0,
        layer,
        side,
        side,
        1,
        layerFormat(family, array.kind),
        count * count * BLOCK_BYTES,
        first * BLOCK_BYTES,
      ),
    );
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    gl.deleteBuffer(buffer);
  }

  function drawLevels(array: LayerArray, layer: number, source: Source): void {
    const program = programFor(array.kind, array.side);
    const frame = gl.createFramebuffer();
    const shift = Math.log2(source.side / array.side);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    startDraw(program, source);
    for (let level = 0; level < levelsOf(array.side); level++) {
      const side = array.side >> level;
      const target = [gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0] as const;
      gl.framebufferTextureLayer(...target, array.texture, level, layer);
      gl.viewport(0, 0, side, side);
      gl.uniform2f(program.uniform('uLevel'), level + shift, side);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    endDraw();
    gl.deleteFramebuffer(frame);
  }

  function rest(): void {
    for (const { texture } of sources.values()) gl.deleteTexture(texture);
    sources.clear();
    if (!blocks) return;
    gl.deleteTexture(blocks.texture);
    gl.deleteFramebuffer(blocks.frame);
    blocks = null;
  }

  return {
    family,
    ready: () => [...programs.values()].map(program => program.ready()).every(Boolean),
    createArray(kind, side, layers) {
      const texture = gl.createTexture();
      const target = gl.TEXTURE_2D_ARRAY;
      gl.bindTexture(target, texture);
      gl.texStorage3D(target, levelsOf(side), layerFormat(family, kind), side, side, layers);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
      if (sharp) gl.texParameterf(target, sharp.TEXTURE_MAX_ANISOTROPY_EXT, ANISOTROPY);
      programFor(kind, side);
      return { texture, kind, side, layers, bytes: arrayBytes(family, side, layers) };
    },
    *press(array, layer, picture) {
      const source = sourceFor(array.kind, picture.side);
      const rows = Math.min(picture.side, UPLOAD_SLICE / (picture.side * 4));
      for (let from = 0; from < picture.side; from += rows) {
        if (from) yield 'work';
        uploadRows(source, picture, from, rows);
      }
      if (!(picture.data instanceof Uint8Array)) picture.data.close();
      gl.generateMipmap(gl.TEXTURE_2D);
      if (family === 'plain') drawLevels(array, layer, source);
      else yield* pressBlocks(array, layer, source);
    },
    rest,
    dispose() {
      rest();
      gl.deleteVertexArray(vertices);
      for (const { program } of programs.values()) gl.deleteProgram(program);
    },
  };
}
