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
  graphicsLost: AbortSignal;
  hour: SkyHour;
  name: 'day' | 'dusk' | 'night';
  /** Half the size; the night has no sharp detail in its picture and always takes it. */
  phone: boolean;
  /** Hands the finished picture to every lit program. */
  show(texture: WebGLTexture): void;
  onProblem(message: string): void;
}

export interface SkyPicture extends CityLayer {
  /** Brings the picture of another hour to the GPU, to be shown by `swap`. */
  load(name: SkyPictureOptions['name'], hour: SkyHour): void;
  /** Shows the picture asked for last, or the bare formula until it is there. */
  swap(): void;
  /** Share of the picture over the formula, 0..1. */
  fade(share: number): void;
}

interface Picture {
  name: SkyPictureOptions['name'];
  hour: SkyHour;
  texture: WebGLTexture;
  width: number;
  /** When it was complete; 0: still on its way. */
  doneAt: number;
  controller: AbortController;
}

const nextFrame = (signal: AbortSignal): Promise<void> =>
  new Promise(done => {
    if (signal.aborted) return done();
    const cancel = () => {
      cancelAnimationFrame(id);
      done();
    };
    const id = requestAnimationFrame(() => {
      signal.removeEventListener('abort', cancel);
      done();
    });
    signal.addEventListener('abort', cancel, { once: true });
  });

/** A layer without draws: it only turns the pictures up. */
export function createSkyPicture(options: SkyPictureOptions): SkyPicture {
  const { context, phone, show, onProblem, graphicsLost } = options;
  const { gl, frame, raw } = context;
  let strength = 1;

  const drop = (picture: Picture | null): void => {
    if (!picture) return;
    picture.controller.abort();
    if (!graphicsLost.aborted) gl.deleteTexture(picture.texture);
  };

  async function fill(picture: Picture): Promise<void> {
    const { name, texture } = picture;
    const { signal } = picture.controller;
    const response = await fetch(
      `${SKY_ROOT}/${name}-${phone || name === 'night' ? '2k' : '4k'}.webp`,
      { signal },
    );
    if (!response.ok) throw new Error(`${response.status}`);
    const blob = await response.blob();
    if (signal.aborted) return;
    const whole = await createImageBitmap(blob, {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    });
    const { width, height } = whole;
    try {
      if (signal.aborted) return;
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
        try {
          await nextFrame(signal);
          if (signal.aborted) return;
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
        } finally {
          slice.close();
        }
      }
    } finally {
      whole.close();
    }
    await nextFrame(signal);
    if (signal.aborted) return;
    raw(() => {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.generateMipmap(gl.TEXTURE_2D);
    });
    picture.width = width;
    picture.doneAt = performance.now();
    if (picture === shown) put(picture);
  }

  function start(name: Picture['name'], hour: SkyHour): Picture {
    const texture = raw(() => gl.createTexture());
    const picture = { name, hour, texture, width: 0, doneAt: 0, controller: new AbortController() };
    fill(picture).catch((error: unknown) => {
      if (!picture.controller.signal.aborted) onProblem(`Небо: ${String(error)}`);
    });
    return picture;
  }

  function put({ hour, texture, width }: Picture): void {
    up = true;
    show(texture);
    raw(() => stale.splice(0).forEach(drop));
    const [x, , z] = hour.towards;
    frame.values[FRAME.sky] = 0.5 - Math.atan2(x, -z) / (2 * Math.PI);
    frame.values[FRAME.sky + 1] = ROUGHEST_LEVEL - Math.log2(4096 / width);
    frame.values[FRAME.sky + 3] = hour.disc;
  }

  /** The picture on the sky, and the one that waits for `swap`. */
  let shown: Picture | null = graphicsLost.aborted ? null : start(options.name, options.hour);
  let next: Picture | null = null;
  const stale: Picture[] = [];
  /** Some picture has been shown; from then on the layer works every frame. */
  let up = false;

  function dispose(): void {
    graphicsLost.removeEventListener('abort', dispose);
    [shown, next, ...stale].forEach(drop);
    shown = next = null;
    stale.length = 0;
    up = false;
  }
  if (shown) graphicsLost.addEventListener('abort', dispose, { once: true });
  return {
    ready: () => up,
    prepare() {
      const share = shown?.doneAt
        ? Math.min((performance.now() - shown.doneAt) / 1000 / FADE_S, 1)
        : 0;
      frame.values[FRAME.sky + 2] = share * share * (3 - 2 * share) * strength;
    },
    load(name, hour) {
      if (!shown) return;
      drop(next);
      next = name === shown.name ? null : start(name, hour);
    },
    swap() {
      if (!shown || !next) return;
      const old = shown;
      shown = next;
      next = null;
      // Until the new one is put, the old texture stays in the map, unseen (share 0).
      stale.push(old);
      if (!shown.doneAt) return;
      // Already there: the cycle fades it in, not the clock.
      shown.doneAt = 1;
      put(shown);
    },
    fade: share => void (strength = share),
    dispose,
  };
}
