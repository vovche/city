// Pictures of leaves and bark on the GPU.
import type { RawGl } from '../city/city-layer';
import type { TreePictures } from './tree-library';

export interface TreeTextures {
  leaves: WebGLTexture;
  leafNormals: WebGLTexture | null;
  barks: WebGLTexture;
  bytes: number;
  dispose(): void;
}

const sizeOf = (picture: TexImageSource): number => (picture as ImageBitmap).width;

export function closePictures(pictures: readonly TexImageSource[]): void {
  for (const picture of pictures) if ('close' in picture) picture.close();
}

/** One layer per call of `raw`, so that no frame carries more than one of them. */
async function layers(
  gl: WebGL2RenderingContext,
  raw: RawGl,
  pictures: readonly TexImageSource[],
  colour: boolean,
  closed: () => boolean,
): Promise<{ texture: WebGLTexture; bytes: number } | null> {
  if (closed()) {
    closePictures(pictures);
    return null;
  }
  const size = sizeOf(pictures[0]!);
  const levels = Math.log2(size) + 1;
  const texture = gl.createTexture();
  const work = (call: () => void): void =>
    raw(() => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
      call();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    });
  work(() => {
    const format = colour ? gl.SRGB8_ALPHA8 : gl.RGBA8;
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, format, size, size, pictures.length);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  });
  for (const [layer, picture] of pictures.entries()) {
    await new Promise(done => setTimeout(done, 0));
    if (closed()) {
      closePictures(pictures.slice(layer));
      gl.deleteTexture(texture);
      return null;
    }
    work(() => {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      const place = [0, 0, layer, size, size, 1] as const;
      const type = [gl.RGBA, gl.UNSIGNED_BYTE] as const;
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, ...place, ...type, picture);
    });
    if ('close' in picture) picture.close();
  }
  work(() => gl.generateMipmap(gl.TEXTURE_2D_ARRAY));
  return { texture, bytes: (size * size * 4 * pictures.length * 4) / 3 };
}

export async function createTreeTextures(
  gl: WebGL2RenderingContext,
  raw: RawGl,
  { leaves, leafNormals, barks }: TreePictures,
  closed: () => boolean,
): Promise<TreeTextures | null> {
  const leaf = await layers(gl, raw, leaves, true, closed);
  const relief = leafNormals.length ? await layers(gl, raw, leafNormals, false, closed) : null;
  const bark = await layers(gl, raw, barks, true, closed);
  const dispose = () => {
    if (leaf) gl.deleteTexture(leaf.texture);
    if (relief) gl.deleteTexture(relief.texture);
    if (bark) gl.deleteTexture(bark.texture);
  };
  if (!leaf || !bark || (leafNormals.length && !relief)) {
    dispose();
    return null;
  }
  return {
    leaves: leaf.texture,
    leafNormals: relief?.texture ?? null,
    barks: bark.texture,
    bytes: leaf.bytes + (relief?.bytes ?? 0) + bark.bytes,
    dispose,
  };
}
