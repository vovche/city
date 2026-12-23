// GLSL of the editor city views (city-view-plugin.ts). `bellViewInfo` = (mode, category, family,
// seed); mode 0 = reality (no-op), 1 = urban planning palette, 2 = blueprint paper. Palette colours
// are display-referred (the city lights sRGB numbers directly); PBR albedo gets them linearised.
import { BLUEPRINT_CLEAR } from './city-view';
import { GROUND_FAMILY as G, ROOF_FAMILY, VIEW_CATEGORY as C } from './city-view-classify';

export const CITY_VIEW_DEFINE = 'BELL_CITY_VIEW';

const v3 = (c: readonly number[]): string => `vec3(${c.map(x => x.toFixed(3)).join(', ')})`;
const is = (code: number): string => `abs(cat - ${code.toFixed(1)}) < 0.5`;
const R = ROOF_FAMILY;

/** Roof colour per family (gamma space), ROOF_FAMILY order. */
export const ROOF_COLOURS: Readonly<Record<number, readonly number[]>> = {
  [R.red]: [0.64, 0.34, 0.25],
  [R.slate]: [0.43, 0.46, 0.5],
  [R.slateDark]: [0.34, 0.37, 0.41],
  [R.brown]: [0.49, 0.36, 0.27],
  [R.green]: [0.35, 0.48, 0.37],
  [R.metal]: [0.63, 0.65, 0.66],
  [R.flat]: [0.47, 0.47, 0.48],
  [R.metalRed]: [0.6, 0.28, 0.25],
  [R.metalGreen]: [0.31, 0.48, 0.4],
  [R.metalBlue]: [0.36, 0.48, 0.6],
  [R.metalBrown]: [0.47, 0.33, 0.25],
  [R.gold]: [0.84, 0.7, 0.36],
};

const roofFamilyGlsl = Object.entries(ROOF_COLOURS)
  .map(
    ([family, colour]) =>
      `  if (abs(fam - ${Number(family).toFixed(1)}) < 0.5) return ${v3(colour)};`,
  )
  .join('\n');

const FUNCTIONS = /* glsl */ `
float bellViewHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float bellViewNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = bellViewHash(i);
  float b = bellViewHash(i + vec2(1.0, 0.0));
  float c = bellViewHash(i + vec2(0.0, 1.0));
  float d = bellViewHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float bellViewLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// Keeps the hue of a source colour, caps its saturation and maps its value into [lo, hi].
vec3 bellViewHarmonize(vec3 c, float lo, float hi, float satMax) {
  float v = max(max(c.r, c.g), c.b);
  float s = (v - min(min(c.r, c.g), c.b)) / max(v, 1e-3);
  vec3 hue = c / max(v, 1e-3);
  float keep = s > 1e-3 ? min(s, satMax) / s : 0.0;
  return mix(vec3(1.0), hue, keep) * mix(lo, hi, clamp(v, 0.0, 1.0));
}
vec3 bellViewRoofFamily(float fam) {
${roofFamilyGlsl}
  return vec3(-1.0);
}
// Roofs: the named family, else the source hue in a mid band; walls: the source hue in a light
// band. Which one a fragment gets follows the surface normal, so merged building batches work.
vec3 bellViewBuilding(float cat, float fam, vec3 orig, vec3 n, float macro, float seed) {
  float up = clamp(n.y, 0.0, 1.0);
  float roofness = ${is(C.roof)} ? smoothstep(0.2, 0.5, up)
    : ${is(C.wall)} ? smoothstep(0.72, 0.9, up) : smoothstep(0.45, 0.7, up);
  vec3 named = bellViewRoofFamily(fam);
  vec3 roof = named.x >= 0.0 ? named : bellViewHarmonize(orig, 0.32, 0.62, 0.48);
  roof *= (0.92 + 0.16 * macro) * mix(vec3(1.03, 1.0, 0.96), vec3(0.97, 1.0, 1.03), seed);
  if (${is(C.roof)}) return roof * mix(0.84, 1.0, roofness);
  vec3 wall = bellViewHarmonize(orig, 0.52, 0.86, 0.42) * (0.95 + 0.08 * macro);
  return mix(wall, roof, roofness);
}
vec3 bellViewGround(float fam, vec3 orig, float n1, float n2, float n3, float macro) {
  vec3 lo = vec3(0.38, 0.47, 0.3);
  vec3 hi = vec3(0.47, 0.55, 0.36);
  if (abs(fam - ${G.meadow.toFixed(1)}) < 0.5) { lo = vec3(0.45, 0.51, 0.32); hi = vec3(0.54, 0.57, 0.38); }
  else if (abs(fam - ${G.park.toFixed(1)}) < 0.5) { lo = vec3(0.34, 0.45, 0.28); hi = vec3(0.43, 0.52, 0.33); }
  else if (abs(fam - ${G.forest.toFixed(1)}) < 0.5) { lo = vec3(0.26, 0.36, 0.22); hi = vec3(0.33, 0.42, 0.26); }
  else if (abs(fam - ${G.cemetery.toFixed(1)}) < 0.5) { lo = vec3(0.38, 0.45, 0.33); hi = vec3(0.45, 0.5, 0.38); }
  else if (abs(fam - ${G.field.toFixed(1)}) < 0.5) { lo = vec3(0.52, 0.53, 0.36); hi = vec3(0.62, 0.59, 0.42); }
  vec3 c = mix(lo, hi, clamp(macro * 0.55 + n1 * 0.45, 0.0, 1.0));
  return c * (0.93 + 0.08 * n2 + 0.04 * n3);
}
vec3 bellViewUrban(vec4 info, vec3 orig, vec3 p, vec3 n) {
  float cat = info.y;
  float fam = info.z;
  float n1 = bellViewNoise(p.xz * 0.11 + vec2(3.1, 7.7));
  float n2 = bellViewNoise(p.xz * 0.47 + vec2(11.3, 2.9));
  float n3 = bellViewNoise(p.xz * 2.3 + vec2(5.2, 8.1));
  float macro = bellViewNoise(p.xz * 0.021 + vec2(info.w * 17.0, 1.3));
  if (${is(C.ground)}) return bellViewGround(fam, orig, n1, n2, n3, macro);
  if (${is(C.roof)} || ${is(C.wall)} || ${is(C.building)})
    return bellViewBuilding(cat, fam, orig, n, macro, info.w);
  if (${is(C.road)}) {
    vec3 c = abs(fam - 2.0) < 0.5 ? vec3(0.6, 0.59, 0.56)
      : abs(fam - 1.0) < 0.5 ? vec3(0.4, 0.4, 0.4) : vec3(0.32, 0.33, 0.34);
    return c * (0.95 + 0.07 * n2 + 0.04 * n3);
  }
  if (${is(C.paving)}) {
    vec3 c = abs(fam - 1.0) < 0.5 ? vec3(0.67, 0.63, 0.55) : vec3(0.66, 0.64, 0.6);
    return c * (0.94 + 0.08 * n1 + 0.04 * n3);
  }
  if (${is(C.dirt)}) {
    vec3 c = abs(fam - 1.0) < 0.5 ? vec3(0.6, 0.57, 0.51)
      : abs(fam - 2.0) < 0.5 ? vec3(0.5, 0.45, 0.35) : vec3(0.55, 0.46, 0.33);
    return c * (0.9 + 0.14 * n1 + 0.06 * n3);
  }
  if (${is(C.marking)}) return vec3(0.88, 0.87, 0.8) * (0.95 + 0.06 * n2);
  if (${is(C.sand)}) {
    vec3 c = abs(fam - 1.0) < 0.5 ? vec3(0.5, 0.46, 0.36) : vec3(0.8, 0.72, 0.55);
    return c * (0.93 + 0.1 * n1);
  }
  if (${is(C.glass)}) return mix(vec3(0.4, 0.5, 0.56), vec3(0.5, 0.6, 0.66), n1);
  if (${is(C.tree)}) {
    vec3 lo = vec3(0.24, 0.38, 0.16);
    vec3 hi = vec3(0.34, 0.48, 0.21);
    if (abs(fam - 1.0) < 0.5) { lo = vec3(0.35, 0.5, 0.2); hi = vec3(0.45, 0.57, 0.26); }
    else if (abs(fam - 2.0) < 0.5) { lo = vec3(0.29, 0.45, 0.21); hi = vec3(0.38, 0.53, 0.26); }
    else if (abs(fam - 3.0) < 0.5) { lo = vec3(0.16, 0.3, 0.18); hi = vec3(0.22, 0.37, 0.22); }
    return mix(lo, hi, n1 * 0.6 + n2 * 0.4) * (0.88 + 0.24 * n3);
  }
  if (${is(C.bark)}) {
    if (abs(fam - 1.0) < 0.5) return vec3(0.82, 0.8, 0.74) * mix(1.0, 0.45, step(0.78, n3));
    return mix(vec3(0.3, 0.24, 0.18), vec3(0.38, 0.3, 0.22), n2) * (0.88 + 0.24 * n3);
  }
  return vec3(-1.0);
}
// Blueprint: paper tints per category; buildings split into wall and roof paper by the normal.
vec3 bellViewPaper(float cat, vec3 n) {
  vec3 paper = ${v3(BLUEPRINT_CLEAR)};
  if (${is(C.road)}) return vec3(0.885, 0.895, 0.905);
  if (${is(C.paving)}) return vec3(0.93, 0.93, 0.915);
  if (${is(C.water)}) return vec3(0.78, 0.87, 0.93);
  if (${is(C.roof)} || ${is(C.wall)} || ${is(C.building)}) {
    float roofness = smoothstep(0.45, 0.7, clamp(n.y, 0.0, 1.0));
    if (${is(C.roof)}) roofness = max(roofness, 0.6);
    return mix(vec3(0.975, 0.97, 0.955), vec3(0.9, 0.9, 0.885), roofness);
  }
  if (${is(C.glass)}) return vec3(0.86, 0.9, 0.93);
  if (${is(C.tree)}) return vec3(0.84, 0.88, 0.82);
  if (${is(C.bark)}) return vec3(0.8, 0.79, 0.76);
  if (${is(C.detail)}) return vec3(0.8, 0.8, 0.78);
  return paper;
}
// Fixed soft light from above: flat ground stays exactly paper, walls read as volumes, and the
// result does not depend on the time of day (no sun, no emissive, no lit windows).
float bellViewPaperShade(vec3 n) {
  vec3 l = normalize(vec3(0.38, 0.86, 0.34));
  float k = clamp(dot(n, l) / l.y, 0.0, 1.0);
  return 0.78 + 0.22 * k;
}
// Display-referred palette or paper for this fragment; a < 0.5 keeps the material's own colour.
vec4 bellViewStyle(vec4 info, vec3 orig, vec3 p, vec3 n) {
  float cat = info.y;
  if (info.x > 1.5) return vec4(bellViewPaper(cat, n), 1.0);
  if (${is(C.sky)} || ${is(C.water)}) return vec4(orig, 0.0);
  vec3 c = bellViewUrban(info, orig, p, n);
  return c.x >= 0.0 ? vec4(c, 1.0) : vec4(orig, 0.0);
}
// Urban water: the water plugin's ripples, Fresnel sky and glints survive as luminance, recoloured
// into one calm planning blue.
vec3 bellViewWater(vec3 c) {
  float l = bellViewLuma(c);
  vec3 water = mix(vec3(0.2, 0.39, 0.48), vec3(0.58, 0.76, 0.84), smoothstep(0.08, 0.6, l));
  return water + max(c - vec3(0.85), vec3(0.0));
}
`;

export const VIEW_DEFINITIONS = `#ifdef ${CITY_VIEW_DEFINE}\n${FUNCTIONS}\n#endif\n`;

/**
 * StandardMaterial, before lights: palette into baseColor, and the material's own tints made
 * neutral where the palette applies (diffuseColor, and the ambient term through `vAmbientColor`,
 * redirected to a grey of the same luminance; lightmaps.ts puts the diffuse tint there).
 */
export const STANDARD_BEFORE_LIGHTS = /* glsl */ `
#ifdef ${CITY_VIEW_DEFINE}
  vec4 bellView = vec4(0.0);
  vec3 bellViewAmbient = vAmbientColor;
  if (bellViewInfo.x > 0.5) {
    bellView = bellViewStyle(bellViewInfo, baseColor.rgb * diffuseColor, vPositionW, normalW);
    if (bellView.a > 0.5) {
      baseColor.rgb = bellView.rgb;
      diffuseColor = vec3(1.0);
      bellViewAmbient = vec3(bellViewLuma(vAmbientColor));
    }
  }
#define vAmbientColor bellViewAmbient
#endif
`;

/**
 * Blueprint haze: the scene fog (redirected through `vFogColor`) may cover at most this share of
 * the paper, so the drawing stays readable from the map altitude; other views keep the fog.
 */
export const BLUEPRINT_HAZE = 0.35;

const hazeCap = (colour: string): string => /* glsl */ `
#ifdef FOG
  vec3 bellViewFogColor = vFogColor;
  if (bellViewInfo.x > 1.5) bellViewFogColor = mix(${colour}.rgb, vFogColor, ${BLUEPRINT_HAZE.toFixed(2)});
#define vFogColor bellViewFogColor
#endif`;

/** StandardMaterial, before fog (after the water/window/sky plugins have written `color`). */
export const STANDARD_BEFORE_FOG = /* glsl */ `
#ifdef ${CITY_VIEW_DEFINE}
  if (bellViewInfo.x > 1.5) {
    if (abs(bellViewInfo.y - ${C.sky.toFixed(1)}) < 0.5) color.rgb = ${v3(BLUEPRINT_CLEAR)};
    else color.rgb = bellView.rgb * bellViewPaperShade(normalW);
    // Paper water is not a mirror: drop the SSR water mask the water plugin wrote into alpha.
    if (abs(bellViewInfo.y - ${C.water.toFixed(1)}) < 0.5) color.a = 1.0;
  } else if (bellViewInfo.x > 0.5 && abs(bellViewInfo.y - ${C.water.toFixed(1)}) < 0.5) {
    color.rgb = bellViewWater(color.rgb);
  }
${hazeCap('color')}
#endif
`;

/** PBR (volumetric trees, bark, people), before lights: linear albedo from the palette. */
export const PBR_BEFORE_LIGHTS = /* glsl */ `
#ifdef ${CITY_VIEW_DEFINE}
  vec4 bellView = vec4(0.0);
  if (bellViewInfo.x > 0.5) {
    bellView = bellViewStyle(bellViewInfo, pow(max(surfaceAlbedo.rgb, vec3(0.0)), vec3(1.0 / 2.2)),
      vPositionW, normalW);
    if (bellView.a > 0.5) surfaceAlbedo.rgb = pow(max(bellView.rgb, vec3(0.0)), vec3(2.2));
  }
#endif
`;

/** PBR, before fog (after the foliage SSS, before the tree fog): blueprint paper, linear. */
export const PBR_BEFORE_FOG = /* glsl */ `
#ifdef ${CITY_VIEW_DEFINE}
  if (bellViewInfo.x > 1.5)
    finalColor.rgb = pow(max(bellView.rgb * bellViewPaperShade(normalW), vec3(0.0)), vec3(2.2));
${hazeCap('finalColor')}
#endif
`;
