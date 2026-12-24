// Tiny texture arrays in plain pixels: what the town shows before the compressed ones are there.
// They cost nothing to make, so the first frame waits for no encoder.
import { layerFormat, levelsOf, type LayerKind } from './blocks/block-formats';
import { resetUnpacking } from './gl-program';

/** One layer per picture, all of them squares of the same side. */
export function createSmallLayers(
  gl: WebGL2RenderingContext,
  kind: LayerKind,
  side: number,
  pictures: readonly Uint8Array[],
): WebGLTexture {
  const target = gl.TEXTURE_2D_ARRAY;
  const texture = gl.createTexture();
  gl.bindTexture(target, texture);
  const format = layerFormat('plain', kind);
  gl.texStorage3D(target, levelsOf(side), format, side, side, pictures.length);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  resetUnpacking(gl);
  pictures.forEach((pixels, layer) =>
    gl.texSubImage3D(target, 0, 0, 0, layer, side, side, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels),
  );
  gl.generateMipmap(target);
  return texture;
}
