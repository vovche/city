// The shore map on the GPU: red = distance to the edge of the water, green = top of what stands
// there. It fills up as tiles arrive.
import type { CityContext } from '../city-layer';
import { resetUnpacking } from '../gl-program';
import type { ShorePatch } from './water-worker';

export interface ShoreMap {
  readonly texture: WebGLTexture;
  put(patch: ShorePatch): void;
  dispose(): void;
}

export function createShoreMap({ gl, raw }: CityContext, size: number): ShoreMap {
  const texture = raw(() => {
    const map = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return map;
  });
  return {
    texture,
    put: ({ rect: { x, z, width, height }, texels }) =>
      raw(() => {
        resetUnpacking(gl);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, z, width, height, gl.RG, gl.UNSIGNED_BYTE, texels);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      }),
    dispose: () => gl.deleteTexture(texture),
  };
}
