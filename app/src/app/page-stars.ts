// Puts the real night sky (sky/) over the pages of the town: the stars as a map for the sky shader,
// the Moon and the sun under the horizon in the frame block.
import { FRAME, writeVec4 } from '../render/light/frame-block';
import { realSky } from '../sky/real-sky';
import { skyInstant } from '../sky/sky-time';
import { MAP_HEIGHT, MAP_WIDTH } from '../sky/star-map';
import { seasonNow } from '../season/state';
import type { PageCity } from './page-city';
import type { Session } from './session';

/** How often the date is looked at again, ms. */
const DATE_CHECK_MS = 60_000;

export function startStars({ params: { date } }: Session, { renderer }: PageCity): void {
  const { gl, frame, raw } = renderer.context;
  const texture = raw(() => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, MAP_WIDTH, MAP_HEIGHT);
    // Read texel by texel; without this it counts as incomplete.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return made;
  });
  let shown = 0;
  let asked = '';
  let disposed = false;

  const update = (): void => {
    if (disposed) return;
    const at = skyInstant(seasonNow.choice, new Date(), date);
    if (at.getTime() === shown) return;
    shown = at.getTime();
    const { stars, moon, sun } = realSky(at);
    raw(() => {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        MAP_WIDTH,
        MAP_HEIGHT,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        stars,
      );
    });
    const up = moon.direction[1] > 0;
    writeVec4(frame.values, FRAME.moon, moon.direction, up ? Math.max(moon.illuminated, 0.01) : 0);
    writeVec4(frame.values, FRAME.moonSun, sun, 0);
  };

  update();
  renderer.setMap('uStarMap', texture);
  renderer.add({
    ready: () => true,
    prepare() {
      const wanted = `${seasonNow.choice} ${Math.floor(performance.now() / DATE_CHECK_MS)}`;
      if (wanted === asked) return;
      asked = wanted;
      // Uploads belong between two frames.
      queueMicrotask(update);
    },
    dispose() {
      disposed = true;
      gl.deleteTexture(texture);
    },
  });
}
