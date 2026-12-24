// Shade of the sun in GLSL: the near sun map around the player, the light map of the whole town
// beyond it, and the clouds over both.

/** Casters farther than this from the shaded place throw a soft edge, m. */
const FAR_CASTER_M = 4;

/** `metres`: depth of the near sun map (near-sun-map.ts). */
export const shadeGlsl = (metres: number): string => `
/** Shades of clouds wander over the land; the phases close after the 1000 s of the clock. */
float cloudShare(vec2 xz) {
#ifdef LEAN
  return 1.0;
#else
  float t = uEye.w * 0.0062831853;
  float cover = sin(xz.x * 0.0081 + t * 7.0 + 1.7 * sin(xz.y * 0.0063 - t * 3.0))
    * sin(xz.y * 0.0097 + 1.3 * sin(xz.x * 0.0057 + t * 2.0));
  return 1.0 - 0.24 * (1.0 - uSun.w) * smoothstep(0.2, 0.75, cover);
#endif
}
/** Share of the sun that reaches a place, 0..1: v from the eye, N its normal. */
float sunShare(vec3 v, vec3 N, Site s) {
  float share = 1.0 - smoothstep(-0.2, 2.0, s.shadowTop - s.height);
#ifdef SUN_MAP
  vec3 q = (uSunProjection * vec4(v + N * 0.12, 1.0)).xyz * 0.5 + 0.5;
  vec2 rim = abs(q.xy - 0.5);
  float inside = 1.0 - smoothstep(0.42, 0.5, max(rim.x, rim.y));
  if (inside > 0.0) {
    float t = uMisc.z;
#ifdef LEAN
    float near = 0.5 * (texture(uSunMap, vec3(q.xy + vec2(-0.4, 0.3) * t, q.z))
      + texture(uSunMap, vec3(q.xy + vec2(0.4, -0.3) * t, q.z)));
#else
    float near = 0.25 * (texture(uSunMap, vec3(q.xy + vec2(-0.5, -0.5) * t, q.z))
      + texture(uSunMap, vec3(q.xy + vec2(0.9, -0.4) * t, q.z))
      + texture(uSunMap, vec3(q.xy + vec2(-0.4, 0.9) * t, q.z))
      + texture(uSunMap, vec3(q.xy + vec2(0.6, 0.7) * t, q.z)));
    // The same again, wider and only for casters far off: their edge is soft, that of a kerb crisp.
    float z = q.z - ${(FAR_CASTER_M / metres).toFixed(6)};
    float far = 0.25 * (texture(uSunMap, vec3(q.xy + vec2(-2.4, -0.9) * t, z))
      + texture(uSunMap, vec3(q.xy + vec2(0.9, -2.4) * t, z))
      + texture(uSunMap, vec3(q.xy + vec2(2.4, 0.9) * t, z))
      + texture(uSunMap, vec3(q.xy + vec2(-0.9, 2.4) * t, z)));
    near = mix(near, far, smoothstep(0.0, 0.4, 1.0 - far));
#endif
    share = mix(share, near, inside);
  }
#endif
  return share * cloudShare(v.xz + uEye.xz);
}
`;
