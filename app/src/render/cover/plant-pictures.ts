// The pictures of grass, flowers and bushes as one texture array, loaded behind the game.
import type { RawGl } from '../city/city-layer';
import { resetUnpacking } from '../city/gl-program';
import type { Place } from './mip-coverage';
import type { PlantLayerReply, PlantLayerRequest } from './plant-picture-worker';

export interface PlantPicture {
  layer: number;
  rect: Place;
  /** Width and height in nature, m. */
  metres: [number, number];
  /** Where the stem stands, as a share of the width. */
  middle: number;
  /** Average linear colour of what is not cut away. */
  mean: [number, number, number];
}

/** `public/assets/plants/plants.json`, written by tools/pack-plants.py. */
export interface PlantManifest {
  size: number;
  layers: number;
  pictures: Record<string, PlantPicture>;
}

export const PLANTS_ROOT = '/assets/plants';
const ANISOTROPY = 2;

export interface PlantPictures {
  readonly texture: WebGLTexture;
  readonly pictures: PlantManifest['pictures'];
}

/** Resolves when every picture is on the GPU. `size`: side of a layer in pixels. */
export async function loadPlantPictures(
  gl: WebGL2RenderingContext,
  size: number,
  raw: RawGl,
  signal: AbortSignal,
): Promise<PlantPictures> {
  const response = await fetch(`${PLANTS_ROOT}/plants.json`, { signal });
  if (!response.ok) throw new Error(`${response.status} ${PLANTS_ROOT}/plants.json`);
  const { layers, pictures } = (await response.json()) as PlantManifest;
  signal.throwIfAborted();
  const texture = raw(() => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, made);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, gl.SRGB8_ALPHA8, size, size, layers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, ANISOTROPY);
    return made;
  });
  // The texture belongs to the cover for its whole lifetime, including the wait for hedges.
  signal.addEventListener('abort', () => gl.deleteTexture(texture), { once: true });
  const worker = new Worker(new URL('./plant-picture-worker.ts', import.meta.url), {
    type: 'module',
  });
  let rejectLayer: ((reason: unknown) => void) | undefined;
  const cancel = () => rejectLayer?.(signal.reason);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    // One layer after the other: at most one waits in memory, and no frame gets two uploads.
    for (let layer = 0; layer < layers; layer++) {
      const levels = await new Promise<Uint8Array[]>((resolve, reject) => {
        rejectLayer = reject;
        worker.onmessage = ({ data }: MessageEvent<PlantLayerReply>) =>
          'levels' in data ? resolve(data.levels) : reject(new Error(data.error));
        worker.onerror = () => reject(new Error('The worker for plant pictures crashed'));
        worker.postMessage({
          layer,
          size,
          colours: `${PLANTS_ROOT}/${layer}.webp`,
          mask: `${PLANTS_ROOT}/${layer}-a.webp`,
          places: Object.values(pictures)
            .filter(picture => picture.layer === layer)
            .map(({ rect }) => rect),
        } satisfies PlantLayerRequest);
      });
      signal.throwIfAborted();
      raw(() => {
        resetUnpacking(gl);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
        levels.forEach((data, level) => {
          const side = size >> level;
          gl.texSubImage3D(
            gl.TEXTURE_2D_ARRAY,
            level,
            0,
            0,
            layer,
            side,
            side,
            1,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            data,
          );
        });
      });
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    worker.terminate();
  }
  return { texture, pictures };
}
