// GLSL for the Okhtyrka procedural sky dome (city-sky.ts): gradient and a cloud layer from the
// shared noise tile, injected into the sky StandardMaterial through a MaterialPlugin.
export const SKY_SHADER_DEFINE = 'BELL_CITY_SKY';

// One texture fetch per sky pixel: R is the big billow shape, G supplies detail and shading.
export const SKY_FUNCTIONS = /* glsl */ `
vec3 bellSkyColor(vec3 d) {
  vec3 horizon = bellSkyA.rgb;
  vec3 zenith = bellSkyB.rgb;
  float h = max(d.y, 0.0);
  vec3 col = mix(horizon, zenith, pow(h, 0.55));
  vec3 sunDir = bellSkyE.xyz;
  float sd = max(dot(d, sunDir), 0.0);
  col += vec3(0.1, 0.085, 0.06) * pow(sd, 12.0) * bellSkyE.w;
  if (d.y > 0.0) {
    float drift = bellSkyC.a;
    vec2 p = (d.xz / (d.y + 0.14) + vec2(drift * 0.013, drift * 0.007)) * 0.19;
    vec4 t = texture2D(bellSkyTex, p);
    float n = t.r * 0.72 + t.g * 0.28;
    float cover = bellSkyB.a;
    float threshold = mix(0.62, 0.38, clamp((cover - 0.5) * 1.8, 0.0, 1.0));
    float shape = smoothstep(threshold, threshold + 0.17, n);
    float fade = smoothstep(0.012, 0.14, d.y);
    float lit = clamp(0.45 + (t.g - 0.5) * 1.6 + (n - 0.5) * 1.8, 0.0, 1.0);
    vec3 cloud = mix(bellSkyD.rgb, bellSkyC.rgb, lit);
    // near the horizon clouds thin into the haze colour
    cloud = mix(horizon, cloud, smoothstep(0.02, 0.24, d.y));
    col = mix(col, cloud, shape * fade);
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
