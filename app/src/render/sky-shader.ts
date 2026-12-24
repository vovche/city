// GLSL for the Okhtyrka procedural sky dome (city-sky.ts): gradient, sun and clouds from the
// shared noise tile, injected into the sky StandardMaterial through a MaterialPlugin.
export const SKY_SHADER_DEFINE = 'BELL_CITY_SKY';
export const SKY_STARS_DEFINE = 'BELL_SKY_STARS';

/** Cloud cells per unit of the cloud plane; the finer layers are eaten out of their edges. */
const CLOUD_SCALE = 0.105;
const DETAIL_SCALE = 0.37;
const WISP_SCALE = 1.3;
/** How far towards the sun the shading sample looks, cloud plane units. */
const SELF_SHADOW_REACH = 0.42;

/**
 * Glow of the haze on the sun's side, added to the horizon and to everything the fog swallows
 * (heightfield-plugin.ts), so the far streets and the sky above them stay one colour. `dir` is the
 * unit view direction, `sun` the direction to the sun.
 */
export const SUN_HAZE_GLSL = /* glsl */ `
float bellSunHaze(vec3 dir, vec3 sun) {
  float side = dot(dir.xz, sun.xz) / max(length(dir.xz) * length(sun.xz), 1e-3);
  float s = max(side, 0.0);
  return s * s * s * exp(-4.0 * max(dir.y, 0.0));
}
`;

/** Stars per unit of the sky plane, one per cell at most. */
const STAR_CELLS = 46;
/** Star radius, share of a cell: about two pixels, smaller ones would flicker. */
const STAR_RADIUS = 0.07;

// `low` spends one texture fetch per sky pixel, the graded presets four.
export const SKY_FUNCTIONS = /* glsl */ `
${SUN_HAZE_GLSL}
#ifdef ${SKY_STARS_DEFINE}
vec3 bellStars(vec3 d) {
  vec2 p = d.xz / (max(d.y, 0.0) + 0.5) * ${STAR_CELLS.toFixed(1)};
  vec2 cell = floor(p);
  vec3 h = fract(sin(vec3(dot(cell, vec2(12.99, 78.23)), dot(cell, vec2(39.35, 11.14)),
                          dot(cell, vec2(73.16, 52.24)))) * 43758.5453);
  float r = length(p - cell - 0.2 - 0.6 * h.xy) / ${STAR_RADIUS};
  float light = smoothstep(0.55, 1.0, h.z) * max(1.0 - r * r, 0.0);
  return mix(vec3(1.0, 0.86, 0.7), vec3(0.75, 0.85, 1.0), h.x) * light * smoothstep(0.05, 0.4, d.y);
}
#endif
vec3 bellSkyColor(vec3 d) {
  vec3 horizon = bellSkyA.rgb;
  vec3 zenith = bellSkyB.rgb;
  float h = max(d.y, 0.0);
  vec3 sunDir = bellSkyE.xyz;
  horizon += bellSkyF.rgb * bellSunHaze(d, sunDir);
  vec3 col = mix(horizon, zenith, pow(h, 0.55));
  float sd = max(dot(d, sunDir), 0.0);
  float sd4 = sd * sd * sd * sd;
  // Wide warm veil, tight glare and the disc itself; clouds cover them.
  vec3 glow = bellSkyG.rgb * (0.16 * sd4 * sd4 + 0.3 * pow(sd, 90.0) + 0.5 * pow(sd, 900.0));
  float disc = smoothstep(0.9989, 0.9993, sd) * bellSkyG.a;
  col += glow * bellSkyE.w;
  col = mix(col, vec3(1.0, 0.985, 0.94), disc);
#ifdef ${SKY_STARS_DEFINE}
  col += bellStars(d);
#endif
  if (d.y > 0.0) {
    float cover = bellSkyB.a;
    float threshold = mix(0.62, 0.38, clamp((cover - 0.5) * 1.8, 0.0, 1.0));
    vec2 p = d.xz / (d.y + 0.14) + vec2(0.013, 0.007) * bellSkyC.a;
    float shape;
    float lit;
    if (bellSkyF.a > 0.5) {
      float base = texture2D(bellSkyTex, p * ${CLOUD_SCALE}).r;
      float detail = texture2D(bellSkyTex, p * ${DETAIL_SCALE}).g - 0.5;
      float wisp = texture2D(bellSkyTex, p * ${WISP_SCALE}).g - 0.5;
      float n = base + detail * 0.3 + wisp * 0.11;
      float dense = n - threshold - 0.05;
      shape = smoothstep(0.0, 0.15, dense);
      // Thickness between this point and the sun: bright rims, grey bellies.
      vec2 toSun = sunDir.xz / max(length(sunDir.xz), 1e-3) * ${SELF_SHADOW_REACH};
      vec4 s = texture2D(bellSkyTex, (p + toSun) * ${CLOUD_SCALE});
      float blocked = clamp((s.r + detail * 0.2 - threshold - 0.04) * 2.6, 0.0, 1.0);
      lit = clamp(1.08 - blocked * 0.75 - clamp(dense, 0.0, 0.5) * 0.7 + wisp * 0.3 + detail * 0.3, 0.0, 1.0);
      lit = max(lit, (1.0 - shape) * 0.9);
    } else {
      vec4 t = texture2D(bellSkyTex, p * 0.19);
      float n = t.r * 0.72 + t.g * 0.28;
      shape = smoothstep(threshold, threshold + 0.17, n);
      lit = clamp(0.45 + (t.g - 0.5) * 1.6 + (n - 0.5) * 1.8, 0.0, 1.0);
    }
    float fade = smoothstep(0.012, 0.14, d.y);
    vec3 cloud = mix(bellSkyD.rgb, bellSkyC.rgb, lit);
    cloud += glow * bellSkyE.w * (0.3 + (1.0 - shape));
    // The sun burns through: its disc stays readable behind a thin cloud.
    shape *= 1.0 - 0.8 * smoothstep(0.988, 0.9985, sd) * bellSkyG.a;
    // near the horizon clouds thin into the haze colour
    cloud = mix(horizon, cloud, smoothstep(0.02, 0.24, d.y));
    col = mix(col, cloud, shape * fade * 0.97);
  }
  return col;
}
`;

/** Custom code chunks for the sky material plugin (vertex varying + fragment colour). */
export function skyCustomCode(shaderType: string): Record<string, string> | null {
  if (shaderType === 'vertex') {
    return {
      CUSTOM_VERTEX_DEFINITIONS: `#ifdef ${SKY_SHADER_DEFINE}\nvarying vec3 bellSkyDir;\n#endif`,
      CUSTOM_VERTEX_MAIN_END: `#ifdef ${SKY_SHADER_DEFINE}\nbellSkyDir = normalize(position);\n#endif`,
    };
  }
  if (shaderType !== 'fragment') return null;
  return {
    CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef ${SKY_SHADER_DEFINE}\nuniform sampler2D bellSkyTex;\nvarying vec3 bellSkyDir;\n${SKY_FUNCTIONS}\n#endif`,
    CUSTOM_FRAGMENT_BEFORE_FOG: `#ifdef ${SKY_SHADER_DEFINE}\ncolor.rgb = bellSkyColor(normalize(bellSkyDir));\n#endif`,
  };
}
