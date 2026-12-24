// Encoders for the block formats of desktops: BC7 (mode 6) for colour with an alpha channel, BC5
// for two independent channels. `encodeBlock` gets 16 texels, 0..255, row by row, and returns the
// 16 bytes of the block as four little-endian words.

/** Four channels on one line through the colours of the block, 16 steps, 7+1 bits per end. */
export const BC7_GLSL = `
vec4 onGrid(vec4 c, out vec4 q, out float odd) {
  vec4 q0 = clamp(floor(c * 0.5 + 0.5), 0.0, 127.0);
  vec4 q1 = clamp(floor((c - 1.0) * 0.5 + 0.5), 0.0, 127.0);
  vec4 d0 = q0 * 2.0 - c;
  vec4 d1 = q1 * 2.0 + 1.0 - c;
  odd = dot(d1, d1) < dot(d0, d0) ? 1.0 : 0.0;
  q = odd > 0.5 ? q1 : q0;
  return q * 2.0 + odd;
}
struct Line { vec4 qa; vec4 qb; float oddA; float oddB; float error; float steps[16]; };
Line tryLine(vec4 texels[16], vec4 a, vec4 b) {
  Line line;
  vec4 from = onGrid(a, line.qa, line.oddA);
  vec4 along = onGrid(b, line.qb, line.oddB) - from;
  float scale = 15.0 / max(dot(along, along), 1.0);
  line.error = 0.0;
  for (int i = 0; i < 16; i++) {
    float s = clamp(floor(dot(texels[i] - from, along) * scale + 0.5), 0.0, 15.0);
    vec4 d = from + along * floor(s * 64.0 / 15.0 + 0.5) / 64.0 - texels[i];
    line.error += dot(d, d);
    line.steps[i] = s;
  }
  return line;
}
/** Ends that fit the chosen steps best, by least squares. */
void refit(vec4 texels[16], Line line, inout vec4 a, inout vec4 b) {
  float aa = 0.0, bb = 0.0, ab = 0.0;
  vec4 ta = vec4(0.0), tb = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    float w = line.steps[i] / 15.0;
    aa += (1.0 - w) * (1.0 - w);
    bb += w * w;
    ab += w * (1.0 - w);
    ta += texels[i] * (1.0 - w);
    tb += texels[i] * w;
  }
  float whole = aa * bb - ab * ab;
  if (whole < 0.001) return;
  a = clamp((ta * bb - tb * ab) / whole, 0.0, 255.0);
  b = clamp((tb * aa - ta * ab) / whole, 0.0, 255.0);
}
uvec4 encodeBlock(vec4 texels[16]) {
  vec4 mean = vec4(0.0);
  for (int i = 0; i < 16; i++) mean += texels[i] / 16.0;
  mat4 spread = mat4(0.0);
  for (int i = 0; i < 16; i++) spread += outerProduct(texels[i] - mean, texels[i] - mean);
  vec4 axis = spread * vec4(0.6, 0.9, 0.5, 0.35);
  for (int i = 0; i < 5; i++) {
    axis = spread * axis;
    axis /= max(max(abs(axis.x), abs(axis.y)), max(max(abs(axis.z), abs(axis.w)), 1e-5));
  }
  axis /= max(length(axis), 1e-5);
  float low = 0.0, high = 0.0;
  for (int i = 0; i < 16; i++) {
    float t = dot(texels[i] - mean, axis);
    low = min(low, t);
    high = max(high, t);
  }
  vec4 a = clamp(mean + axis * low, 0.0, 255.0);
  vec4 b = clamp(mean + axis * high, 0.0, 255.0);
  Line best = tryLine(texels, a, b);
  for (int i = 0; i < 2; i++) {
    refit(texels, best, a, b);
    Line next = tryLine(texels, a, b);
    if (next.error < best.error) best = next;
  }
  // The format drops the top bit of the first step, so it must be 0.
  bool turned = best.steps[0] > 7.5;
  uvec4 A = uvec4(turned ? best.qb : best.qa);
  uvec4 B = uvec4(turned ? best.qa : best.qb);
  uint oddA = uint(turned ? best.oddB : best.oddA);
  uint oddB = uint(turned ? best.oddA : best.oddB);
  uvec4 words = uvec4(
    0x40u | A.r << 7 | B.r << 14 | A.g << 21 | B.g << 28,
    B.g >> 4 | A.b << 3 | B.b << 10 | A.a << 17 | B.a << 24 | oddA << 31,
    oddB, 0u);
  for (int i = 0; i < 16; i++) {
    uint s = uint(turned ? 15.0 - best.steps[i] : best.steps[i]);
    if (i == 0) words.z |= s << 1;
    else if (i < 8) words.z |= s << (4 * i);
    else words.w |= s << (4 * (i - 8));
  }
  return words;
}
`;

/** Two channels, each with ends of its own and 8 steps between them. */
export const BC5_GLSL = `
/** Sum of the squared errors when x is coded between the ends (from the high to the low one). */
float tryEnds(float x[16], vec2 ends, out float steps[16]) {
  float error = 0.0;
  float width = max(ends.x - ends.y, 1e-3);
  for (int i = 0; i < 16; i++) {
    steps[i] = clamp(floor((ends.x - x[i]) / width * 7.0 + 0.5), 0.0, 7.0);
    float d = ends.x - width * steps[i] / 7.0 - x[i];
    error += d * d;
  }
  return error;
}
uvec2 encodeChannel(float x[16]) {
  vec2 ends = vec2(0.0, 255.0);
  for (int i = 0; i < 16; i++) ends = vec2(max(ends.x, x[i]), min(ends.y, x[i]));
  ends = floor(ends + 0.5);
  float steps[16];
  float error = tryEnds(x, ends, steps);
  float aa = 0.0, bb = 0.0, ab = 0.0, ta = 0.0, tb = 0.0;
  for (int i = 0; i < 16; i++) {
    float w = steps[i] / 7.0;
    aa += (1.0 - w) * (1.0 - w);
    bb += w * w;
    ab += w * (1.0 - w);
    ta += x[i] * (1.0 - w);
    tb += x[i] * w;
  }
  float whole = aa * bb - ab * ab;
  if (whole > 0.001) {
    vec2 fitted = floor(clamp(vec2(ta * bb - tb * ab, tb * aa - ta * ab) / whole, 0.0, 255.0) + 0.5);
    float other[16];
    if (fitted.x > fitted.y && tryEnds(x, fitted, other) < error) {
      ends = fitted;
      steps = other;
    }
  }
  uint low = 0u, high = 0u;
  for (int i = 0; i < 16; i++) {
    uint s = uint(steps[i]);
    uint code = ends.x == ends.y || s == 0u ? 0u : s == 7u ? 1u : s + 1u;
    if (i < 8) low |= code << (3 * i);
    else high |= code << (3 * (i - 8));
  }
  return uvec2(uint(ends.x) | uint(ends.y) << 8 | low << 16, low >> 16 | high << 8);
}
uvec4 encodeBlock(vec4 texels[16]) {
  float r[16], g[16];
  for (int i = 0; i < 16; i++) {
    r[i] = texels[i].r;
    g[i] = texels[i].g;
  }
  return uvec4(encodeChannel(r), encodeChannel(g));
}
`;
