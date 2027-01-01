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
/** Front breast label and a larger label across the back, on service vests only. */
float bellPolice(vec3 p) {
  bool front = p.z > 0.0;
  float height = front ? 0.014 : 0.022;
  vec2 at = vec2(front ? p.x + 0.049 : -p.x, p.y - (front ? 0.742 : 0.737)) / height;
  at.x += 2.64;
  if (abs(at.y) > 0.86 || at.x < -0.13 || at.x > 5.45 || abs(p.z) < 0.035) return 0.0;
  int index = int(floor((at.x + 0.12) / 0.79));
  vec2 q = vec2(at.x - float(index) * 0.79, at.y);
  float l = bellSegment(q, vec2(0.0, -0.48), vec2(0.0, 0.48));
  float r = bellSegment(q, vec2(0.55, -0.48), vec2(0.55, 0.48));
  float t = bellSegment(q, vec2(0.0, 0.48), vec2(0.55, 0.48));
  float b = bellSegment(q, vec2(0.0, -0.48), vec2(0.55, -0.48));
  float i = bellSegment(q, vec2(0.25, -0.48), vec2(0.25, 0.48));
  float d = min(min(l, r), t);
  if (index == 1) d = min(d, b);
  if (index == 2) d = min(min(r, t), bellSegment(q, vec2(0.0, -0.48), vec2(0.18, 0.48)));
  if (index == 3 || index == 5) d = i;
  if (index == 4) d = min(min(l, r), min(b, bellSegment(q, vec2(0.61, -0.48), vec2(0.61, -0.7))));
  if (index == 6) d = min(min(r, t), min(bellSegment(q, vec2(0.0, 0.13), vec2(0.55, 0.13)),
    min(bellSegment(q, vec2(0.0, 0.13), vec2(0.0, 0.48)), bellSegment(q, vec2(0.0, -0.48), vec2(0.34, 0.13)))));
  return bellDisc(d, 0.063);
}
/** Unrolls the cloth: around the body and down it, or around a sleeve and along it. */
vec2 bellCloth(vec3 p) {
  if (abs(p.x) > 0.115 && p.y > 0.6) return vec2(p.z, p.x);
  return vec2(atan(p.x, abs(p.z) + 0.02) * sign(p.z) * 0.12, p.y);
}
/** Cloth coordinates are in the rest pose. Fade the weave at a distance. */
vec3 bellField(vec3 p, vec3 base, bool vest) {
  vec2 cloth = (p.y > 0.57 ? bellCloth(p) : p.xy + vec2(p.z * 0.72, 0.0)) * 118.0;
  float nearby = 1.0 - smoothstep(0.9, 3.2, length(fwidth(cloth)));
  vec2 cell = floor(cloth);
  vec2 large = floor(cell / 3.0);
  float patches = fract(0.389 * large.x + 0.618 * large.y + 0.113 * large.x * large.y);
  float flecks = fract(dot(cell, vec2(0.213, 0.455)));
  float band = patches * 0.74 + flecks * 0.26;
  vec3 paint = mix(vec3(0.21, 0.22, 0.149), vec3(0.47, 0.48, 0.335), step(0.31, band));
  paint = mix(paint, vec3(0.62, 0.59, 0.419), step(0.56, band));
  paint = mix(paint, vec3(0.29, 0.245, 0.189), step(0.74, band));
  if (!vest) return mix(base,paint,nearby*0.86);
  vec3 carrier = mix(vec3(0.28, 0.29, 0.197), paint, nearby*0.18);
  if(p.z > 0.035 && abs(p.x + 0.046) < 0.025 && abs(p.y-0.748) < 0.014)
    return p.y>0.748 ? vec3(0.08,0.38,0.72) : vec3(0.99,0.8,0.14);
  return carrier;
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
// A jersey number in the rest coordinates of the cloth. Two digits share the same strokes.
float bellDigit(int digit, vec2 q, float bold) {
  int mask = digit==0?63:digit==1?6:digit==2?91:digit==3?79:digit==4?102:digit==5?109:digit==6?125:digit==7?7:digit==8?127:111;
  vec2 a = abs(q);
  float lane = abs(a.y-0.5);
  float bar = a.y<0.5?64.0:q.y>0.0?1.0:8.0;
  float edge = q.x>0.0?(q.y>0.0?2.0:4.0):(q.y>0.0?32.0:16.0);
  float h = mod(floor(float(mask)/bar),2.0)*bellDisc(max(a.x-0.52,abs(lane-0.5)-0.11),bold);
  float v = mod(floor(float(mask)/edge),2.0)*bellDisc(max(abs(a.x-0.5)-0.1,lane-0.5),bold);
  return max(h,v);
}
float bellNumber(int number, vec2 q, float bold) {
  return number<10 ? bellDigit(number, q, bold)
    : q.x<0.0 ? bellDigit(number/10, q+vec2(0.69,0.0), bold) : bellDigit(number-number/10*10, q-vec2(0.69,0.0), bold);
}
/** A snowflake for the home team and a bullfinch for the guests; q spans -1 … 1. */
float bellCrest(bool home, vec2 q) {
  if (home) {
    float a = mod(atan(q.x, q.y) + 0.5236, 1.0472) - 0.5236;
    vec2 h = length(q) * vec2(abs(sin(a)), cos(a));
    float d = bellSegment(h, vec2(0.0), vec2(0.0, 0.95));
    d = min(d, min(bellSegment(h, vec2(0.0, 0.5), vec2(0.27, 0.78)), bellSegment(h, vec2(0.0, 0.24), vec2(0.15, 0.4))));
    return bellDisc(d, 0.065);
  }
  float d = min(length((q - vec2(-0.05, -0.18)) * vec2(0.92, 1.0)) - 0.56, length(q - vec2(0.3, 0.44)) - 0.32);
  d = min(d, min(bellSegment(q, vec2(-0.45, -0.4), vec2(-0.98, -0.78)) - 0.1, bellSegment(q, vec2(0.58, 0.42), vec2(0.76, 0.36)) - 0.05));
  float cut = min(length(q - vec2(0.37, 0.53)) - 0.055, bellSegment(q, vec2(0.05, 0.0), vec2(-0.5, -0.46)) - 0.045);
  return bellDisc(max(d, -cut), 0.0);
}
/** Kinds from 200 on are the sweaters of the ice: number behind, crest before, or stripes. */
float bellHockey(int kind, vec3 p) {
  if (kind >= ${PATTERN.official}) return bellStripe(p.x * 15.0, 0.25);
  if (p.z < 0.0) return bellNumber(kind - kind / 100 * 100, vec2(-p.x, p.y - 0.71) / 0.07, 0.05);
  return bellCrest(kind < ${PATTERN.hockeyAway}, vec2(p.x, p.y - 0.712) / 0.062);
}
/** Cover of the print; p is the rest place in body heights with the chest at 0.735. */
float bellPrint(int kind, vec3 p) {
  if (kind >= ${PATTERN.hockeyHome}) return bellHockey(kind, p);
  if (kind>=100) {
    int number=kind-100;
    vec2 local=vec2(-p.x,p.y-0.71)/0.072;
    if(p.z>0.0) local=vec2(p.x+0.034,p.y-0.735)/0.025;
    float trim=bellDisc(abs(abs(p.x)-0.092),0.004)*step(0.59,p.y);
    return max(trim,bellNumber(number,local,0.0));
  }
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
