// Prints on tops, drawn in the fragment shader from the rest place of the cloth: they stay sharp at
// any distance and cost neither textures nor draws. The numbers are PATTERN.
import { PATTERN } from './crowd-pattern';

/** Radius of a chest print in body heights. */
const PRINT_SIZE = 0.062;

export const PRINT_GLSL = /* glsl */ `
/** Share of a stripe of half width w at x, softened to the pixel size. */
float bellStripe(float x, float w) {
  float d = abs(fract(x) - 0.5);
  float soft = max(fwidth(x), 0.0001);
  return mix(1.0 - smoothstep(w - soft, w + soft, d), 2.0 * w, clamp(soft * 2.0 - 0.6, 0.0, 1.0));
}
/** Inside where d < r. */
float bellDisc(float d, float r) {
  float soft = max(fwidth(d), 0.0001);
  return 1.0 - smoothstep(r - soft, r + soft, d);
}
float bellSegment(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
}
/** Unrolls the cloth: around the body and down it, or around a sleeve and along it. */
vec2 bellCloth(vec3 p) {
  if (abs(p.x) > 0.115 && p.y > 0.6) return vec2(p.z, p.x);
  return vec2(atan(p.x, abs(p.z) + 0.02) * sign(p.z) * 0.12, p.y);
}
/** Pictures; q spans -1 … 1, y up. */
float bellPicture(int kind, vec2 q) {
  if (kind == ${PATTERN.star}) {
    float a = atan(q.x, q.y);
    float wedge = abs(mod(a + 0.6283, 1.2566) - 0.6283);
    return bellDisc(length(q) * cos(wedge) + length(q) * sin(wedge) * 1.376, 0.95);
  }
  if (kind == ${PATTERN.heart}) {
    vec2 h = vec2(abs(q.x), q.y + 0.95) * 0.62;
    float d = h.x + h.y > 1.0
      ? length(h - vec2(0.25, 0.75)) - 0.3536
      : min(length(h - vec2(0.0, 1.0)), length(h - 0.5 * max(h.x + h.y, 0.0))) * sign(h.x - h.y);
    return bellDisc(d, 0.0);
  }
  if (kind == ${PATTERN.bolt}) {
    float top = max(max(-q.y - 0.12, q.y - 0.95), abs(q.x + 0.05 - q.y * 0.42) - 0.27);
    float low = max(max(q.y - 0.12, -q.y - 0.95), abs(q.x - 0.05 - q.y * 0.42) - 0.27 * (1.0 + q.y));
    return bellDisc(min(top, low), 0.0);
  }
  if (kind == ${PATTERN.cat}) {
    vec2 h = vec2(abs(q.x), q.y);
    float face = length(h * vec2(0.86, 1.0) - vec2(0.0, -0.15)) - 0.66;
    float ear = max(max(h.x - 0.72, -h.y), h.y - 0.95 + abs(h.x - 0.5) * 2.0);
    float cut = min(length((h - vec2(0.27, -0.02)) * vec2(1.3, 1.0)) - 0.12,
      min(bellSegment(h, vec2(0.0, -0.32), vec2(0.14, -0.42)), bellSegment(h, vec2(0.36, -0.28), vec2(0.62, -0.22))) - 0.035);
    return bellDisc(max(min(face, ear), -cut), 0.0);
  }
  if (kind == ${PATTERN.smile}) {
    vec2 h = vec2(abs(q.x), q.y);
    float mouth = max(abs(length(q) - 0.52) - 0.07, q.y + 0.08);
    float cut = min(length((h - vec2(0.3, 0.26)) * vec2(1.4, 1.0)) - 0.15, mouth);
    return bellDisc(max(length(q) - 0.9, -cut), 0.0);
  }
  // 67: two rings with their strokes.
  float six = min(abs(length(q - vec2(-0.52, -0.3)) - 0.3), bellSegment(q, vec2(-0.8, -0.2), vec2(-0.36, 0.68)));
  float seven = min(bellSegment(q, vec2(0.14, 0.62), vec2(0.82, 0.62)), bellSegment(q, vec2(0.82, 0.62), vec2(0.38, -0.62)));
  return bellDisc(min(six, seven), 0.13);
}
/** Cover of the print; p is the rest place in body heights with the chest at 0.735. */
float bellPrint(int kind, vec3 p) {
  if (kind == ${PATTERN.stripes}) return bellStripe(p.y * 34.0, 0.24);
  if (kind == ${PATTERN.plaid})
    return 0.45 * bellStripe(p.y * 22.0, 0.22) + 0.45 * bellStripe(bellCloth(p).x * 22.0, 0.22);
  if (kind == ${PATTERN.dots}) {
    vec2 cell = bellCloth(p) * 30.0;
    cell.x += 0.5 * mod(floor(cell.y), 2.0);
    return bellDisc(length(fract(cell) - 0.5), 0.24);
  }
  if (kind == ${PATTERN.block}) return bellDisc(0.72 - p.y, 0.0);
  float front = step(0.02, p.z);
  vec2 q = vec2(p.x, p.y - 0.725);
  if (kind == ${PATTERN.emblem}) return front * bellDisc(length(q), 0.034);
  if (kind == ${PATTERN.embroidery}) {
    // A chain of diamonds down the chest and a thin edge on both sides.
    float inside = front * step(0.6, p.y);
    float diamond = abs(fract(p.y * 34.0) - 0.5) + abs(p.x) * 24.0;
    float edge = bellDisc(abs(abs(p.x) - 0.026), 0.0022);
    return inside * max(bellDisc(abs(diamond - 0.36), 0.12), edge);
  }
  q /= ${PRINT_SIZE};
  return front * step(max(abs(q.x), abs(q.y)), 1.2) * bellPicture(kind, q);
}
`;
