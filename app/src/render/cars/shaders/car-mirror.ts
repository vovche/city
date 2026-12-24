// What lacquer, glass and chrome of a car see around them: the sky of the frame, the houses that
// really stand along the street (from the height map of the town), a line of trees where nothing
// does, and the road below. Needs FRAME_GLSL, SKY_GLSL, LIGHT_GLSL and NOISE_GLSL before it.

/** Two rings of the town around the car that are asked for their height, m. */
const NEAR_RING_M = 12;
const FAR_RING_M = 30;

export const carMirrorGlsl = (metresOfRed: number): string => `
#ifndef LEAN
uniform highp sampler2D uHeights;
#endif
/** Light on a wall that looks along n (flat), as a mirror shows it. */
vec3 wallLight(vec2 n) {
  return ambientLight(vec3(n.x, 0.0, n.y)) * 0.75 + uBounce.rgb * 0.5
    + uSunLight.rgb * max(dot(n, uSun.xz), 0.0) * 0.55;
}
vec3 carMirror(vec3 d, vec3 P, Site s, float rough) {
  float flatly = max(length(d.xz), 0.02);
  vec2 way = d.xz / flatly;
  float up = d.y / flatly;
  vec3 sky = skyMirror(normalize(vec3(d.x, max(d.y, 0.012), d.z)), rough);
  float soft = 0.02 + rough * 0.7;
  float trees = 0.05 + 0.13 * noise(way * 5.0 + P.xz * 0.03);
#ifdef LEAN
  float skyline = max(trees, 0.1 + 1.1 * (1.0 - s.open));
  float house = 1.0 - s.open;
  float reach = ${NEAR_RING_M}.0;
#else
  vec2 q = (P.xz - uMap.xy) * uMap.z;
  float near = textureLod(uHeights, q + way * ${NEAR_RING_M}.0 * uMap.z, 0.0).r * ${metresOfRed.toFixed(3)};
  float far = textureLod(uHeights, q + way * ${FAR_RING_M}.0 * uMap.z, 0.0).r * ${metresOfRed.toFixed(3)};
  float nearLine = (near - 1.0) / ${NEAR_RING_M}.0;
  float farLine = (far - 1.0) / ${FAR_RING_M}.0;
  float reach = nearLine > farLine ? ${NEAR_RING_M}.0 : ${FAR_RING_M}.0;
  float skyline = max(nearLine, farLine);
  float house = smoothstep(0.0, 0.06, skyline - trees * 0.6);
  skyline = max(skyline, trees);
#endif
  float hidden = 1.0 - smoothstep(skyline - soft, skyline + soft, up);
  vec3 seen = sky;
  if (hidden > 0.0) {
    vec2 hit = P.xz + way * reach;
    // Walls follow the grid of the world, so the picture stays put while the car moves.
    float along = abs(way.x) > abs(way.y) ? hit.y : hit.x;
    vec3 light = wallLight(-way);
    float block = floor(along / 9.0);
    vec3 wall = mix(vec3(0.42, 0.37, 0.3), vec3(0.3, 0.27, 0.24), hash21(vec2(block, floor(way.x * 3.0))));
    // Rows of windows, as long as the mirror is sharp enough to show them.
    vec2 pane = abs(fract(vec2(along / 2.6, up * reach / 3.0)) - 0.5);
    float window = (1.0 - smoothstep(0.2, 0.3, max(pane.x, pane.y))) * (1.0 - smoothstep(0.0, 0.3, rough))
      * (1.0 - smoothstep(0.3, 0.8, fwidth(along) / 2.6));
    wall *= 1.0 - 0.6 * window;
    vec3 stands = mix(vec3(0.035, 0.05, 0.02) * (light + 0.25 * uSunLight.rgb), wall * light, house);
    // Lit rooms after dark.
    stands += vec3(1.0, 0.62, 0.3) * window * house * uSun.w * step(0.72, hash21(floor(vec2(along / 2.6, up * reach / 3.0)))) * 0.14;
    seen = mix(sky, stands, hidden);
  }
  float below = 1.0 - smoothstep(-soft, soft * 0.5, up);
  if (below > 0.0) {
    float away = max(s.height, 0.15) / max(-d.y, 0.03);
    // Close by the car itself takes the sky from the road.
    float open = mix(0.3, 1.0, smoothstep(0.1, 1.6, away * flatly)) * s.open;
    float lit = 1.0 - smoothstep(-0.2, 2.0, s.shadowTop);
    vec3 road = vec3(0.15, 0.145, 0.135) * (ambientLight(vec3(0.0, 1.0, 0.0)) * open + uSunLight.rgb * uSun.y * lit)
      + 0.15 * lampLight(P + d * min(away, 6.0), vec3(0.0, 1.0, 0.0));
    seen = mix(seen, road, below);
  }
  return seen;
}
`;
