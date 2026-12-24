// Where the pictures of the cars lie in one texture array: large ones have a layer of their own,
// small ones share. Pure layout first, then the GPU side.
import type { RawGl } from '../city/city-layer';
import { resetUnpacking } from '../city/gl-program';

export interface SheetCell {
  layer: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Free pixels around a picture, filled with its own rim, and the smaller pictures they last for. */
const RIM = 16;
const MIP_LEVELS = 5;

/** Shelves from the tallest picture down; the cells come back in the order of `sizes`. */
export function layoutSheet(
  sizes: readonly { width: number; height: number }[],
  side: number,
): { cells: SheetCell[]; layers: number } {
  const cells: SheetCell[] = [];
  const shelves: { layer: number; y: number; height: number; x: number }[] = [];
  const used: number[] = [];
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b]!.height - sizes[a]!.height);
  for (const i of order) {
    const { width, height } = sizes[i]!;
    let shelf = shelves.find(s => s.height >= height && s.x + width <= side);
    if (!shelf) {
      let layer = used.findIndex(y => y + height <= side);
      if (layer < 0) layer = used.push(0) - 1;
      shelf = { layer, y: used[layer]!, height, x: 0 };
      used[layer]! += height + RIM * 2;
      shelves.push(shelf);
    }
    cells[i] = { layer: shelf.layer, x: shelf.x, y: shelf.y, width, height };
    shelf.x += width + RIM * 2;
  }
  return { cells, layers: Math.max(used.length, 1) };
}

/** Uploads one picture per step, so that a phone does not stop for all of them at once. */
export async function uploadSheet(
  gl: WebGL2RenderingContext,
  raw: RawGl,
  pictures: readonly ImageBitmap[],
  { cells, layers }: { cells: readonly SheetCell[]; layers: number },
  side: number,
  pause: () => Promise<void>,
): Promise<WebGLTexture> {
  const target = gl.TEXTURE_2D_ARRAY;
  const texture = raw(() => {
    const made = gl.createTexture();
    gl.bindTexture(target, made);
    gl.texStorage3D(target, MIP_LEVELS, gl.SRGB8_ALPHA8, side, side, layers);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return made;
  });
  for (const [i, picture] of pictures.entries()) {
    const { layer, x, y, width, height } = cells[i]!;
    raw(() => {
      resetUnpacking(gl);
      gl.bindTexture(target, texture);
      const put = (dx: number, dy: number): void => {
        if (x + dx < 0 || y + dy < 0 || x + dx + width > side || y + dy + height > side) return;
        gl.texSubImage3D(
          target,
          0,
          x + dx,
          y + dy,
          layer,
          width,
          height,
          1,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          picture,
        );
      };
      // Shifted copies first: what they leave around the picture is its rim.
      for (const [dx, dy] of [
        [RIM, 0],
        [-RIM, 0],
        [0, RIM],
        [0, -RIM],
        [0, 0],
      ] as const)
        put(dx, dy);
    });
    picture.close();
    await pause();
  }
  raw(() => {
    gl.bindTexture(target, texture);
    gl.generateMipmap(target);
  });
  return texture;
}
