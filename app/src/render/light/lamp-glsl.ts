// Light of street lamps and headlights in GLSL. Reads the lamp map (lamp-map.ts): how much lamp
// light reaches a place, from where, and how white it is. Needs FRAME_GLSL and `uLampMap`.

/** Windows of the lamp map as multiples of the side of the near one, all around one middle. */
export const FAR_WINDOW = 4;
export const CAR_WINDOW = 0.5;
/** Side of the near window, m. */
export const NEAR_WINDOW_M = 384;
/** Height of a lamp above its street, m. */
export const LAMP_HEIGHT_M = 7;
/** Offsets to the lamps are stored in shares of this, m. */
export const OFFSET_RANGE_M = 48;
/** The map keeps this share of the light, so that eight bits still hold four lamps at once. */
export const STORED_SHARE = 0.25;
/** Colour of a sodium lamp and of a white one, of about the same brightness. */
export const SODIUM = [2.5, 1.27, 0.4] as const;
export const WHITE = [1.9, 1.75, 1.5] as const;

const vec3 = (rgb: readonly number[]): string => `vec3(${rgb.map(v => v.toFixed(3)).join(', ')})`;
const f = (value: number): string => value.toFixed(4);

/**
 * The atlas is one and a half times as high as wide: the near window on top, below it the far one
 * and the headlights of the cars, side by side.
 */
export const LAMP_GLSL = `
const vec3 SODIUM_LIGHT = ${vec3(SODIUM)};
const vec3 WHITE_LIGHT = ${vec3(WHITE)};
/** Light of lamps at a place: strength for a surface that faces them, direction, whiteness. */
struct Lamps { float power; vec3 to; float white; };
/** height: metres above the ground. */
Lamps lampsAt(vec2 xz, float height) {
  vec2 q = (xz - uLamps.xy) * uLamps.z - 0.5;
  vec2 rim = abs(q);
  float edge = max(rim.x, rim.y);
  Lamps l = Lamps(0.0, vec3(0.0, 1.0, 0.0), 0.0);
  if (edge > ${f(FAR_WINDOW / 2 - 0.01)}) return l;
  vec2 uv = edge < 0.497 ? vec2(q.x + 0.5, (q.y + 0.5) * ${f(2 / 3)})
    : vec2(q.x * ${f(0.5 / FAR_WINDOW)} + 0.25, q.y * ${f(1 / 3 / FAR_WINDOW)} + ${f(5 / 6)});
  vec4 m = textureLod(uLampMap, uv, 0.0);
  if (m.r < 0.0004) return l;
  vec2 offset = (m.gb / m.r * 2.0 - 1.0) * ${f(OFFSET_RANGE_M)};
  float up = ${f(LAMP_HEIGHT_M)} - height;
  float flat2 = dot(offset, offset);
  float r2 = flat2 + up * up;
  // The map knows the light on the ground: higher up the lamp is nearer, above it there is none.
  float nearer = min((flat2 + ${f(LAMP_HEIGHT_M ** 2)}) / max(r2, 1.0), 2.0);
  l.power = m.r * ${f(1 / STORED_SHARE)} * uLamps.w * nearer * smoothstep(-0.5, 4.0, up)
    * (1.0 - smoothstep(${f(FAR_WINDOW * 0.38)}, ${f(FAR_WINDOW / 2 - 0.01)}, edge));
  l.to = vec3(offset.x, up, offset.y) * inversesqrt(max(r2, 0.01));
  l.white = m.a / m.r;
  return l;
}
/** Headlights of the other cars; they light low things only. */
float carBeams(vec2 xz, vec3 N, float height) {
  vec2 q = ((xz - uLamps.xy) * uLamps.z - 0.5) * ${f(1 / CAR_WINDOW)};
  vec2 rim = abs(q);
  if (uBeamTo.w <= 0.0 || max(rim.x, rim.y) > 0.495 || height > 3.0) return 0.0;
  vec4 m = textureLod(uLampMap, vec2(q.x * 0.5 + 0.75, q.y * ${f(1 / 3)} + ${f(5 / 6)}), 0.0);
  if (m.r < 0.0004) return 0.0;
  vec2 to = normalize(m.gb / m.r * 2.0 - 1.0 + 1e-4);
  return m.r * ${f(1 / STORED_SHARE)} * uBeamTo.w
    * (0.6 * max(N.y, 0.0) + 1.1 * max(dot(N.xz, to), 0.0)) * mix(1.0, 0.12, smoothstep(0.5, 1.5, height));
}
/** Dipped headlights of the player: a bright patch ahead, a wide one near by, dark above the edge. */
float ownBeam(vec3 P, vec3 N, float height) {
  if (uBeamAt.w <= 0.0) return 0.0;
  vec2 d = P.xz - uBeamAt.xz;
  float ahead = dot(d, uBeamTo.xy);
  if (ahead < 0.2 || ahead > 75.0) return 0.0;
  float side = dot(d, vec2(-uBeamTo.y, uBeamTo.x));
  float wide = side / (1.5 + 0.48 * ahead);
  float narrow = (side - 0.03 * ahead) / (0.75 + 0.115 * ahead);
  float beam = 1.05 * exp(-wide * wide) / (1.0 + ahead * ahead * 0.004)
    + 1.25 * exp(-narrow * narrow) * smoothstep(0.5, 12.0, ahead) / (1.0 + ahead * ahead * 0.0006);
  float rest = 1.0 - ahead / 75.0;
  // It opens like a fan: beside the car the light starts farther ahead, without a line across.
  float apart = max(abs(side) - 0.8, 0.0);
  float begin = smoothstep(0.1, 1.6 + 0.9 * apart, ahead - 0.4 * apart);
  // The edge follows the road, over a crest too, and climbs towards the right kerb.
  float above = min(height, P.y - uBeamAt.y - uBeamTo.z * ahead);
  float edge = 0.75 + 0.2 * clamp(side - 0.5, 0.0, 0.22 * ahead);
  float lit = mix(1.0, 0.22, smoothstep(-0.15, 0.2 + 0.02 * ahead, above - edge));
  vec2 to = -d * inversesqrt(max(dot(d, d), 0.01));
  return uBeamAt.w * beam * rest * min(rest * 2.0, 1.0) * begin * lit
    * (0.62 * max(N.y, 0.0) + 1.1 * max(dot(N.xz, to), 0.0) + 0.06);
}
vec3 headlights(vec3 P, vec3 N, float height) {
  return WHITE_LIGHT * (ownBeam(P, N, height) + carBeams(P.xz + N.xz * 0.6, N, height));
}
float heightAbove(vec3 P) {
  return max(P.y - textureLod(uLightMap, (P.xz - uMap.xy) * uMap.z, 0.0).b * uMap.w, 0.0);
}
/** Lamps that hang over a street light the side of a wall that looks at them. */
vec3 lampMatte(Lamps l, vec3 N) {
  return mix(SODIUM_LIGHT, WHITE_LIGHT, l.white) * l.power * (0.08 + 0.92 * max(dot(N, l.to), 0.0));
}
/** Light of street lamps and headlights on a surface at P in the world; nothing by day. */
vec3 lampLight(vec3 P, vec3 N) {
  if (uLamps.w <= 0.0) return vec3(0.0);
  float height = heightAbove(P);
  return lampMatte(lampsAt(P.xz + N.xz * 1.2, height), N) + headlights(P, N, height);
}
/** The same as the eye sees it: V towards the eye, wet 0..1. */
vec3 lampShine(vec3 P, vec3 N, vec3 V, float height, vec3 albedo, float rough, vec3 f0) {
  if (uLamps.w <= 0.0) return vec3(0.0);
  Lamps l = lampsAt(P.xz + N.xz * 1.2, height);
  vec3 seen = albedo * (lampMatte(l, N) + headlights(P, N, height));
#ifndef LEAN
  // Worn asphalt is matte from above and a dim mirror along the street: lamps draw long streaks.
  float nl = dot(N, l.to);
  if (l.power > 0.002 && nl > 0.0) {
    vec3 H = normalize(l.to + V);
    float a = mix(min(rough, 0.62), 0.3, uHalo.w);
    a *= a;
    float nh = max(dot(N, H), 0.0);
    float d = nh * nh * (a * a - 1.0) + 1.0;
    float vh = 1.0 - max(dot(V, H), 0.0);
    float vh2 = vh * vh;
    vec3 share = f0 + (1.0 - f0) * vh2 * vh2 * vh;
    float nv = max(dot(N, V), 0.0);
    // Light leaves a rough surface along itself only in part.
    float hidden = 4.0 * (nl * (1.0 - a) + a) * (nv * (1.0 - a) + a);
    seen += mix(SODIUM_LIGHT, WHITE_LIGHT, l.white) * l.power * nl
      * share * min(a * a / (d * d * hidden), 12.0);
  }
#endif
  return seen;
}
`;
