// What people made of the ground around their houses, as a map: trodden earth, beds, drives.
// Works in every shader stage. Needs FRAME_GLSL before it.
import { PHASE_STEPS, TURN_STEPS } from './cover-kinds';
import { LEVELS } from './cover-levels';

/** Levels of the map, finest first; each is one layer of the texture and one field of `uCover`. */
export const GROUND_MAP_LEVELS = LEVELS;

export const GROUND_MAP_GLSL = `
uniform highp sampler2DArray uGroundMap;
/**
 * earth, bed, hard: how sure each of them covers the place, 0.5 on its border (see lay-cover-glsl.ts
 * for clean edges). leaf: share the leaves of a crop hide,
 * where there is earth: share of sand in it. The rest is known only near the eye:
 * crop 0..7, turn = direction across the rows in radians, phase = where the first one lies,
 * seed 0..1 of the bed, earthKind and hardKind of cover-kinds.ts.
 */
struct Cover {
  float earth; float bed; float hard; float crop; float turn;
  float leaf; float phase; float seed; float earthKind; float hardKind;
};
/** pixel: metres from one pixel to the next; zero for the finest picture. */
Cover coverWide(vec2 xz, float pixel) {
  float far = distance(xz, uEye.xz);
  vec4 m = vec4(0.0);
  float left = 1.0;
  for (int level = 0; level < ${LEVELS}; level++) {
    vec4 window = uCover[level];
    if (left <= 0.0 || far >= window.w) continue;
    float share = left * (1.0 - smoothstep(window.w * 0.8, window.w, far));
    float lod = log2(max(pixel / window.x, 1.0));
    m += share * textureLod(uGroundMap, vec3(xz * window.z, float(level)), lod);
    left -= share;
  }
  Cover c = Cover(m.r, m.g, m.b, -1.0, 0.0, m.a, 0.0, 0.0, 0.0, 0.0);
  if (far < uCover[0].w && m.r + m.g + m.b > 0.01) {
    ivec2 at = ivec2(floor(xz / uCover[0].x)) & (textureSize(uGroundMap, 0).xy - 1);
    ivec4 d = ivec4(texelFetch(uGroundMap, ivec3(at, ${LEVELS}), 0) * 255.0 + 0.5);
    c.crop = float(d.r & 15);
    c.earthKind = float((d.r >> 4) & 3);
    c.hardKind = float(d.r >> 6);
    c.turn = float(d.g) * ${(Math.PI / TURN_STEPS).toFixed(9)};
    c.seed = float(d.b) / 255.0;
    c.phase = float(d.a) / ${PHASE_STEPS}.0;
  }
  return c;
}
/** For vertex shaders and single places. */
Cover coverAt(vec2 xz) { return coverWide(xz, 0.0); }
`;
