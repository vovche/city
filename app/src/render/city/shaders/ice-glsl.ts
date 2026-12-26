// Frozen water: dull ice with clear dark stretches, snow blown into drifts and white cracks. One
// walks on it (season/ice.ts). Needs the water fragment shader before it.
export const ICE_GLSL = `
vec4 iceColour(vec3 P, Site site, float inside) {
  float drift = noise(P.xz * 0.055) * 0.62 + noise(P.xz * 0.31) * 0.26 + noise(P.xz * 1.9) * 0.12;
  // Snow lies thickest along the banks.
  float snow = smoothstep(0.44, 0.6, drift + 0.16 * (1.0 - smoothstep(0.0, 4.0, inside)));
  vec3 clear_ = mix(vec3(0.035, 0.055, 0.07), vec3(0.19, 0.24, 0.29), noise(P.xz * 0.13 + 7.0));
  vec2 bent = P.xz + vec2(noise(P.xz * 0.4), noise(P.xz * 0.4 + 31.0)) * 2.2;
  float line = abs(noise(bent * 0.29) - 0.5);
  float crack = (1.0 - smoothstep(0.004, 0.012 + fwidth(line), line)) * (1.0 - smoothstep(25.0, 70.0, length(vPlace)));
  clear_ = mix(clear_, vec3(0.55, 0.6, 0.66), crack * 0.7);
  Surface s = Surface(mix(clear_, vec3(0.72, 0.75, 0.8) * (0.92 + 0.16 * noise(P.xz * 3.0)), snow),
    mix(0.07, 0.85, snow), vec3(0.0, 1.0, 0.0), 1.0, vec3(0.03));
  winterDone = true;
  return finish(s, site, vec3(0.0));
}
`;
