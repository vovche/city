// Encoders for the block formats every OpenGL ES 3 phone reads: ETC2 with an EAC alpha channel for
// colour, EAC RG11 for two independent channels. Same `encodeBlock` as in bc-glsl.ts. The format
// counts texels column by column and stores its 64-bit halves with the highest byte first.

const EAC_GLSL = `
const ivec4 EAC_BELOW[16] = ivec4[16](
  ivec4(3, 6, 9, 15), ivec4(3, 7, 10, 13), ivec4(2, 5, 8, 13), ivec4(2, 4, 6, 13),
  ivec4(3, 6, 8, 12), ivec4(3, 7, 9, 11), ivec4(4, 7, 8, 11), ivec4(3, 5, 8, 11),
  ivec4(2, 6, 8, 10), ivec4(2, 5, 8, 10), ivec4(2, 4, 8, 10), ivec4(2, 5, 7, 10),
  ivec4(3, 4, 7, 10), ivec4(1, 2, 3, 10), ivec4(4, 6, 8, 9), ivec4(3, 5, 7, 9));
uint highByteFirst(uint w) {
  return w << 24 | (w & 0xff00u) << 8 | (w >> 8 & 0xff00u) | w >> 24;
}
/** One channel: a middle, a width and one of 16 sets of 8 steps, which lie the same on both sides. */
uvec2 encodeChannel(float x[16]) {
  float low = 255.0, high = 0.0;
  for (int i = 0; i < 16; i++) {
    low = min(low, x[i]);
    high = max(high, x[i]);
  }
  float bestError = 1e9, bestBase = 0.0, bestWidth = 1.0;
  int bestSet = 13;
  for (int k = 0; k < 32; k++) {
    vec4 below = vec4(EAC_BELOW[k >> 1]);
    float ideal = (high - low) / (2.0 * below.w - 1.0);
    float width = clamp(floor(ideal) + float(k & 1), 1.0, 15.0);
    float base = clamp(floor((high + low + width) * 0.5 + 0.5), 0.0, 255.0);
    float error = 0.0;
    for (int i = 0; i < 16; i++) {
      // Above the middle the steps are one shorter than below: fold both sides together.
      float d = (x[i] - base) / width;
      vec4 off = abs(vec4(d > -0.5 ? d + 1.0 : -d) - below);
      float nearest = min(min(off.x, off.y), min(off.z, off.w)) * width;
      error += nearest * nearest;
    }
    if (error < bestError) {
      bestError = error;
      bestBase = base;
      bestWidth = width;
      bestSet = k >> 1;
    }
  }
  vec4 below = vec4(EAC_BELOW[bestSet]);
  uint head = uint(bestBase) << 24 | uint(bestWidth) << 20 | uint(bestSet) << 16;
  uint tail = 0u;
  for (int n = 0; n < 16; n++) {
    float d = (x[(n & 3) * 4 + (n >> 2)] - bestBase) / bestWidth;
    bool above = d > -0.5;
    vec4 off = abs(vec4(above ? d + 1.0 : -d) - below);
    uint code = 0u;
    if (off.y < off.x) code = 1u;
    if (off.z < min(off.x, off.y)) code = 2u;
    if (off.w < min(min(off.x, off.y), off.z)) code = 3u;
    if (above) code += 4u;
    int at = 45 - 3 * n;
    if (at >= 32) head |= code << (at - 32);
    else {
      tail |= code << at;
      if (at > 29) head |= code >> (32 - at);
    }
  }
  return uvec2(highByteFirst(head), highByteFirst(tail));
}
`;

export const RG11_GLSL = `${EAC_GLSL}
uvec4 encodeBlock(vec4 texels[16]) {
  float r[16], g[16];
  for (int i = 0; i < 16; i++) {
    // The format has 11 bits: a step of its base is 8 of 2047, with half a step added.
    vec2 x = texels[i].rg * (2047.0 / 8.0 / 255.0) - 0.5;
    r[i] = x.r;
    g[i] = x.g;
  }
  return uvec4(encodeChannel(r), encodeChannel(g));
}
`;

/**
 * Colour: two halves of the block, side by side or above each other, each with one colour and four
 * steps of brightness.
 */
export const ETC2_GLSL = `${EAC_GLSL}
const vec2 STEPS[8] = vec2[8](vec2(2, 8), vec2(5, 17), vec2(9, 29), vec2(13, 42), vec2(18, 60),
  vec2(24, 80), vec2(33, 106), vec2(47, 183));
struct Half { vec3 q; int set; float error; };
vec3 widened(vec3 q, bool fine) {
  return fine ? q * 8.0 + floor(q / 4.0) : q * 17.0;
}
bool inSecond(int i, bool stacked) {
  return stacked ? i >= 8 : (i & 3) >= 2;
}
Half tryHalf(vec4 texels[16], bool second, bool stacked, vec3 q, bool fine) {
  Half best = Half(q, 0, 1e9);
  vec3 base = widened(q, fine);
  for (int set = 0; set < 8; set++) {
    vec2 steps = STEPS[set];
    float error = 0.0;
    for (int k = 0; k < 8; k++) {
      int i = stacked ? k + (second ? 8 : 0) : (k >> 1) * 4 + (k & 1) + (second ? 2 : 0);
      vec3 d = texels[i].rgb - base;
      float light = (d.r + d.g + d.b) / 3.0;
      float step = abs(light) < (steps.x + steps.y) * 0.5 ? steps.x : steps.y;
      vec3 left = clamp(base + (light < 0.0 ? -step : step), 0.0, 255.0) - texels[i].rgb;
      error += dot(left, left);
    }
    if (error < best.error) {
      best.error = error;
      best.set = set;
    }
  }
  return best;
}
/** The rounded mean and its neighbours one step darker and lighter. */
Half bestHalf(vec4 texels[16], bool second, bool stacked, vec3 mean, bool fine) {
  float top = fine ? 31.0 : 15.0;
  vec3 q = floor(mean * top / 255.0 + 0.5);
  Half best = tryHalf(texels, second, stacked, q, fine);
  for (float shift = -1.0; shift < 1.5; shift += 2.0) {
    Half other = tryHalf(texels, second, stacked, clamp(q + shift, 0.0, top), fine);
    if (other.error < best.error) best = other;
  }
  return best;
}
uvec2 encodeColour(vec4 texels[16]) {
  Half A, B;
  bool bestStacked = false, bestFine = false;
  float bestError = 1e9;
  for (int way = 0; way < 2; way++) {
    bool stacked = way == 1;
    vec3 a = vec3(0.0), b = vec3(0.0);
    for (int i = 0; i < 16; i++)
      if (inSecond(i, stacked)) b += texels[i].rgb / 8.0;
      else a += texels[i].rgb / 8.0;
    Half fa = bestHalf(texels, false, stacked, a, true);
    Half fb = bestHalf(texels, true, stacked, b, true);
    vec3 step = fb.q - fa.q;
    bool fine = all(greaterThan(step, vec3(-4.5))) && all(lessThan(step, vec3(3.5)));
    if (!fine) {
      fa = bestHalf(texels, false, stacked, a, false);
      fb = bestHalf(texels, true, stacked, b, false);
    }
    if (fa.error + fb.error < bestError) {
      bestError = fa.error + fb.error;
      A = fa;
      B = fb;
      bestStacked = stacked;
      bestFine = fine;
    }
  }
  uvec3 a = uvec3(A.q), b = uvec3(B.q);
  uint head;
  if (bestFine) {
    uvec3 step = uvec3(ivec3(B.q) - ivec3(A.q)) & 7u;
    head = a.r << 27 | step.r << 24 | a.g << 19 | step.g << 16 | a.b << 11 | step.b << 8 | 2u;
  } else {
    head = a.r << 28 | b.r << 24 | a.g << 20 | b.g << 16 | a.b << 12 | b.b << 8;
  }
  head |= uint(A.set) << 5 | uint(B.set) << 2 | (bestStacked ? 1u : 0u);
  vec3 baseA = widened(A.q, bestFine), baseB = widened(B.q, bestFine);
  uint tail = 0u;
  for (int n = 0; n < 16; n++) {
    int i = (n & 3) * 4 + (n >> 2);
    bool second = inSecond(i, bestStacked);
    vec2 steps = STEPS[second ? B.set : A.set];
    vec3 d = texels[i].rgb - (second ? baseB : baseA);
    float light = (d.r + d.g + d.b) / 3.0;
    if (light < 0.0) tail |= 1u << (16 + n);
    if (abs(light) >= (steps.x + steps.y) * 0.5) tail |= 1u << n;
  }
  return uvec2(highByteFirst(head), highByteFirst(tail));
}
uvec4 encodeBlock(vec4 texels[16]) {
  float open[16];
  for (int i = 0; i < 16; i++) open[i] = texels[i].a;
  return uvec4(encodeChannel(open), encodeColour(texels));
}
`;
