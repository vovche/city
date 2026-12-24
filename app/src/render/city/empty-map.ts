import { ARRAY_MAPS, type SharedMap } from './texture-units';

/** One black pixel, for the maps nobody has filled yet. */
export function emptyMap(gl: WebGL2RenderingContext, name: SharedMap): WebGLTexture {
  const texture = gl.createTexture();
  const black = new Uint8Array(4);
  if (ARRAY_MAPS.has(name)) {
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1, 1, 1);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, black);
  } else {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, black);
  }
  return texture;
}
