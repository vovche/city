// Exposed light -> screen, once in TypeScript (for tests and tools) and once in GLSL.
//
// The curve is that of a friendly camera: nearly straight in the shade, so that shaded streets stay
// readable, bending more and more towards white, which it reaches only far above a sunlit wall.
import type { Rgb } from './sky-model';

/** How soon the curve bends. */
export const TONE_BEND = 0.444;
/** From here on it bends towards 1. */
const KNEE = 0.8;
/** Share of the colour that is dimmed as a whole: bright brick and lawns keep their hue. */
const KEEP_HUE = 0.3;

const press = (x: number): number => {
  const t = x / (1 + TONE_BEND * x);
  const over = Math.max(t - KNEE, 0) / (1 - KNEE);
  return Math.min(t, KNEE) + ((1 - KNEE) * over) / (1 + over);
};

/** The curve alone; linear in, linear out. */
export function toned(light: Rgb): Rgb {
  const top = Math.max(...light, 1e-4);
  const whole = press(top) / top;
  return light.map(x => (1 - KEEP_HUE) * press(x) + KEEP_HUE * x * whole) as unknown as Rgb;
}

/** What the screen shows, 0..255. */
export const displayed = (light: Rgb): Rgb =>
  toned(light).map(
    c => 255 * (c > 0.0031308 ? 1.055 * c ** (1 / 2.4) - 0.055 : 12.92 * c),
  ) as unknown as Rgb;

const f = (value: number): string => value.toFixed(4);

/** Exposed light -> screen: the curve, then sRGB from square roots, true to a third of a step. */
export const TONE_GLSL = `
vec3 display(vec3 light) {
  vec3 x = max(light, 0.0);
  float top = max(x.r, max(x.g, max(x.b, 1e-4)));
  vec4 t = vec4(x, top);
  t /= 1.0 + ${f(TONE_BEND)} * t;
  vec4 over = max(t - ${f(KNEE)}, 0.0) * ${f(1 / (1 - KNEE))};
  t = min(t, ${f(KNEE)}) + ${f(1 - KNEE)} * over / (1.0 + over);
  vec3 c = ${f(1 - KEEP_HUE)} * t.rgb + x * (${f(KEEP_HUE)} * t.a / top);
  vec3 s1 = sqrt(c);
  vec3 s2 = sqrt(s1);
  return 0.662002687 * s1 + 0.68412206 * s2 - 0.323583601 * sqrt(s2) - 0.022541147 * c;
}
`;
