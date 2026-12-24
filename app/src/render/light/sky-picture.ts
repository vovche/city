// The photographed sky: loads behind the running game, goes to the GPU in slices and fades in over
// the formula, which has the same mean colours. Everything that mirrors the sky reads it too.
import type { CityContext, CityLayer } from '../city/city-layer';
import { FRAME } from './frame-block';
import type { SkyHour } from './sky-model';

/** Written by tools/sky/pack-sky.py: the upper half of the world, the sun in the middle column. */
const SKY_ROOT = '/assets/sky';
/** Rows that go to the GPU in one frame: 1 MB of a picture 4096 pixels wide. */
const SLICE_ROWS = 64;
const FADE_S = 1.5;
/** Level of the picture that is as blurred as a mirror of roughness 1, for 4096 pixels. */
const ROUGHEST_LEVEL = 10.3;

export interface SkyPictureOptions {
  context: CityContext;
  hour: SkyHour;
  name: 'day' | 'dusk' | 'night';
  /** Half the size; the night has no sharp detail in its picture and always takes it. */
  phone: boolean;
  /** Hands the finished picture to every lit program. */
  show(texture: WebGLTexture): void;
  onProblem(message: string): void;
}

const nextFrame = (): Promise<unknown> => new Promise(done => requestAnimationFrame(done));

/** A layer without draws: it only turns the picture up. */
export function createSkyPicture(options: SkyPictureOptions): CityLayer {
  const { context, hour, name, phone, show, onProblem } = options;
  const { gl, frame, raw } = context;
  const texture = raw(() => {
    const picture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, picture);
    return picture;
  });
  let shownAt = 0;
  let disposed = false;

  async function load(): Promise<void> {
    const response = await fetch(
      `${SKY_ROOT}/${name}-${phone || name === 'night' ? '2k' : '4k'}.webp`,
    );
    if (!response.ok) throw new Error(`${response.status}`);
    const blob = await response.blob();
    const whole = await createImageBitmap(blob, {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    });
    const { width, height } = whole;
    if (disposed) return;
    raw(() => {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, Math.log2(width) + 1, gl.SRGB8_ALPHA8, width, height);
      // Round the world without a seam, but not over the zenith.
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    });
    for (let y = 0; y < height; y += SLICE_ROWS) {
      const slice = await createImageBitmap(whole, 0, y, width, SLICE_ROWS);
      await nextFrame();
      if (disposed) return;
      raw(() => {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          y,
          width,
          SLICE_ROWS,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          slice,
        );
      });
      slice.close();
    }
    whole.close();
    raw(() => {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.generateMipmap(gl.TEXTURE_2D);
    });
    show(texture);
    const [x, , z] = hour.towards;
    frame.values[FRAME.sky] = 0.5 - Math.atan2(x, -z) / (2 * Math.PI);
    frame.values[FRAME.sky + 1] = ROUGHEST_LEVEL - Math.log2(4096 / width);
    frame.values[FRAME.sky + 3] = hour.disc;
    shownAt = performance.now();
  }
  load().catch((error: unknown) => onProblem(`Небо: ${String(error)}`));

  return {
    ready: () => shownAt > 0,
    prepare() {
      const share = Math.min((performance.now() - shownAt) / 1000 / FADE_S, 1);
      frame.values[FRAME.sky + 2] = share * share * (3 - 2 * share);
    },
    dispose() {
      disposed = true;
      gl.deleteTexture(texture);
    },
  };
}
