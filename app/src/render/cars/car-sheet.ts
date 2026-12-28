// Where the pictures of the cars lie in one texture array: large ones have a layer of their own,
// small ones share. Pure layout first, then the GPU side.
import type { RawGl } from '../city/city-layer';
import { resetUnpacking } from '../city/gl-program';

export interface PictureArea {
  width: number;
  height: number;
  /** Offset into the original bitmap and full dimensions for unmodified UVs. */
  source?: { x: number; y: number; width: number; height: number };
}

export interface SheetCell extends PictureArea {
  layer: number;
  x: number;
  y: number;
}

const MIP_LEVELS = 5;
/** Each side of a cell keeps one full texel at the coarsest level. */
export const MIP_RIM_PX = 1 << (MIP_LEVELS - 1);
const aligned = (pixels: number): number => Math.ceil(pixels / MIP_RIM_PX) * MIP_RIM_PX;

export interface SheetLayout {
  cells: SheetCell[];
  width: number;
  height: number;
  layers: number;
}

/** Account for exactly the five levels allocated by texStorage3D. */
export function sheetBytes({ width, height, layers }: SheetLayout): number {
  let pixels = 0;
  for (let level = 0; level < MIP_LEVELS; level++) pixels += (width >> level) * (height >> level);
  return pixels * layers * 4;
}

/**
 * Rows of pictures in descending height. The longest dimension of a source picture sets the width
 * only. A 1024 × 1056 layer fits two 1024 × 512 images and their rims where a square takes two layers.
 */
export function layoutSheet(
  sizes: readonly PictureArea[],
  width: number,
  limit = width,
): SheetLayout {
  const cells: SheetCell[] = [];
  const shelves: { height: number; x: number; cells: SheetCell[] }[] = [];
  const order = sizes
    .map((_, i) => i)
    .sort((a, b) => sizes[b]!.height - sizes[a]!.height || sizes[b]!.width - sizes[a]!.width);
  for (const i of order) {
    const size = sizes[i]!;
    if (size.width > width || size.height > limit)
      throw new Error('car picture exceeds texture size');
    let shelf = shelves.find(row => row.x + size.width <= width);
    if (!shelf) {
      shelf = { height: aligned(size.height), x: 0, cells: [] };
      shelves.push(shelf);
    }
    const cell: SheetCell = { layer: 0, x: shelf.x, y: 0, width: size.width, height: size.height };
    if (size.source) cell.source = size.source;
    shelf.cells.push(cell);
    cells[i] = cell;
    shelf.x += aligned(size.width) + MIP_RIM_PX * 2;
  }
  // Score layer heights at mip boundaries. The same row order is used when writing the winner.
  const used = new Int32Array(shelves.length);
  function stack(height: number, write = false): number {
    let layers = 0;
    for (const shelf of shelves) {
      let layer = 0;
      while (layer < layers && used[layer]! + shelf.height > height) layer++;
      if (layer === layers) used[layers++] = 0;
      if (write)
        for (const cell of shelf.cells) {
          cell.y = used[layer]!;
          cell.layer = layer;
        }
      used[layer]! += shelf.height + MIP_RIM_PX * 2;
    }
    return Math.max(layers, 1);
  }
  let height = shelves[0]?.height ?? MIP_RIM_PX;
  let layers = stack(height);
  const ceiling = Math.min(limit, width * 2);
  for (let h = height + MIP_RIM_PX; h <= ceiling && layers > 1; h += MIP_RIM_PX) {
    const count = stack(h);
    if (h * count < height * layers) {
      height = h;
      layers = count;
    }
  }
  stack(height, true);
  return { cells, width, height, layers };
}

/** Uploads one picture per step, so that a phone does not stop for all of them at once. */
export async function uploadSheet(
  gl: WebGL2RenderingContext,
  raw: RawGl,
  pictures: readonly ImageBitmap[],
  { cells, layers, width: sheetWidth, height: sheetHeight }: SheetLayout,
  maxAnisotropy: number,
  pause: () => Promise<void>,
  signal?: AbortSignal,
): Promise<WebGLTexture> {
  const target = gl.TEXTURE_2D_ARRAY;
  let uploaded = 0;
  let texture: WebGLTexture | null = null;
  try {
    signal?.throwIfAborted();
    texture = gl.createTexture();
    if (!texture) throw new Error('could not allocate car texture');
    raw(() => {
      gl.bindTexture(target, texture);
      gl.texStorage3D(target, MIP_LEVELS, gl.SRGB8_ALPHA8, sheetWidth, sheetHeight, layers);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (sheetWidth > 1024) {
        // Keep the unprefixed extension check. Babylon also accepts vendor-prefixed versions.
        const ext = gl.getExtension('EXT_texture_filter_anisotropic');
        if (ext)
          gl.texParameterf(target, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAnisotropy));
      }
    });
    for (const [i, picture] of pictures.entries()) {
      const { layer, x, y, width, height, source } = cells[i]!;
      raw(() => {
        resetUnpacking(gl);
        gl.bindTexture(target, texture);
        const put = (left: number, top: number, w: number, h: number): void => {
          gl.texSubImage3D(
            target,
            0,
            left,
            top,
            layer,
            w,
            h,
            1,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            picture,
          );
        };
        // Only upload the edge strips for mipmap padding. A shifted full-size copy sends the
        // same image up to five times, overwriting most of the pixels on the next transfer.
        const left = source?.x ?? 0,
          top = source?.y ?? 0;
        const rimX = Math.min(MIP_RIM_PX, width),
          rimY = Math.min(MIP_RIM_PX, height);
        const right = x + width + rimX <= sheetWidth,
          bottom = y + height + rimY <= sheetHeight;
        try {
          if (left) gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, left);
          if (top) gl.pixelStorei(gl.UNPACK_SKIP_ROWS, top);
          put(x, y, width, height);
          if (x >= rimX) put(x - rimX, y, rimX, height);
          if (y >= rimY) put(x, y - rimY, width, rimY);
          if (right) {
            gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, left + width - rimX);
            put(x + width, y, rimX, height);
            if (bottom) gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, left);
          }
          if (bottom) {
            gl.pixelStorei(gl.UNPACK_SKIP_ROWS, top + height - rimY);
            put(x, y + height, width, rimY);
          }
        } finally {
          if (left || right) gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
          if (top || bottom) gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
        }
      });
      picture.close();
      uploaded++;
      await pause();
      signal?.throwIfAborted();
    }
    raw(() => {
      gl.bindTexture(target, texture);
      gl.generateMipmap(target);
    });
    return texture;
  } catch (error) {
    if (texture) raw(() => gl.deleteTexture(texture));
    for (let i = uploaded; i < pictures.length; i++) pictures[i]!.close();
    throw error;
  }
}
