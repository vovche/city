// What weather does to roofs and walls, and the three surfaces with a light of their own:
// polished metal, leaves, painted sheets of fences.
import { SURFACE_TRAIT as TRAIT } from '../look-kinds';

export const WALL_WEAR = `
/** Moss, rust and replaced sheets. m: metres across and down the slope. */
void roofWear(inout Surface s, Wall w, vec3 P, vec2 m, int trait, float seed) {
  float far = max(w.px.x, w.px.y);
  float calm = 1.0 - smoothstep(0.15, 0.6, far);
  float wide = noise(P.xz * 0.21 + seed * 40.0);
  // Stains run down the slope: long along the fall, narrow across it.
  float run = 0.5, fine = 0.5;
  if (calm > 0.0) run = mix(0.5, noise(m * vec2(2.3, 0.45) + seed * 13.0), calm);
  if (far < 0.16) fine = mix(0.5, noise(P.xz * 6.3), 1.0 - smoothstep(0.04, 0.16, far));
  float stain = wide * 0.45 + run * 0.35 + fine * 0.2;
  // Moss likes the side that never sees the sun.
  float north = smoothstep(0.2, -0.3, s.normal.z);
  if (trait == ${TRAIT.slate}) {
    vec2 at = vec2(m.x / 1.13, m.y / 1.6);
    float sheet = hash21(vec2(floor(at.x), floor(at.y + 0.3 * floor(at.x))) + seed * 57.0);
    float moss = smoothstep(0.5, 0.78, stain + 0.1 * north) * (0.3 + 0.35 * north);
    s.albedo *= (0.82 + 0.3 * stain) * (1.0 + ((sheet - 0.5) * 0.16 + 0.3 * step(0.97, sheet)) * calm);
    s.albedo = mix(s.albedo, vec3(0.085, 0.09, 0.045), moss);
  } else if (trait == ${TRAIT.felt}) {
    float mended = step(0.93, hash21(floor(P.xz / 2.3) + 11.0)) * calm;
    float puddle = smoothstep(0.45, 0.75, stain);
    s.albedo *= (1.0 + 0.4 * mended) * (0.9 + 0.7 * puddle);
    s.albedo = mix(s.albedo, vec3(0.16, 0.145, 0.12), 0.25 * puddle);
  } else {
    // Sheets of painted metal fade unevenly; old ones rust in streaks.
    float sheet = hash21(vec2(floor(m.x / 0.65), floor(m.y / 2.1)) + seed * 57.0);
    float rust = smoothstep(0.6, 0.85, wide * 0.35 + run * 0.65) * smoothstep(0.72, 0.95, seed);
    s.albedo *= (0.88 + 0.24 * wide) * (1.0 + (sheet - 0.5) * 0.1 * calm) * (0.94 + 0.12 * run);
    s.albedo = mix(s.albedo, vec3(0.15, 0.07, 0.035), 0.4 * rust);
    s.rough = mix(s.rough, 0.85, rust);
  }
}

/** Rain, sun and mud on a wall. height: above the ground, m. */
void wallWear(inout Surface s, Wall w, int trait, float height, float seed) {
  // Every house was painted another year; the south side is the palest.
  float year = pick(seed, 40.0) - 0.5;
  s.albedo *= 1.0 + 0.14 * year * vec3(1.0, 0.9, 0.75);
  float south = max(w.N.z, 0.0);
  s.albedo = mix(s.albedo, vec3(dot(s.albedo, vec3(0.3, 0.6, 0.1))) * 1.12, 0.16 * south);
  float calm = 1.0 - smoothstep(0.12, 0.5, w.px.x);
  float run = 0.45;
  if (calm > 0.0) run = mix(0.45, noise(vec2(w.at.x * 2.9, w.at.y * 0.22 + seed * 9.0)), calm);
  // Broad clouds of dirt; two waves are cheaper than noise and nobody sees them repeat.
  float broad = 0.5 + 0.25 * (sin(w.at.x * 0.61 + seed * 60.0 + 1.7 * sin(w.at.y * 0.47)) + sin(w.at.y * 0.83 - w.at.x * 0.23));
  float soft = trait == ${TRAIT.plaster} || trait == ${TRAIT.panel} ? 1.0 : 0.5;
  s.albedo *= 1.0 - soft * (0.13 * smoothstep(0.55, 0.95, run) + 0.12 * (broad - 0.35));
  // Splashes and rising damp: the foot is dark and brown, its edge uneven.
  float damp = 1.0 - smoothstep(0.1, 0.75 + 0.7 * run, height);
  s.albedo *= mix(vec3(1.0), vec3(0.62, 0.58, 0.52), damp * 0.8);
}

/** Gold leaf and zinc: nothing but the sky, the street and the sun in their own colour. */
vec3 metalLight(Surface s, Wall w, vec3 v, Site site) {
  vec3 to = v / w.distance;
  vec3 R = reflect(to, s.normal);
  float seen = mix(0.35, 1.0, site.open) * s.shade;
  float roofs = 0.1 * (noise(R.xz * 5.0) - 0.5);
  // The town around a dome: a sunlit band under the horizon, darker towards its foot.
  vec3 below = uBounce.rgb * mix(1.5, 0.55, smoothstep(0.0, -0.7, R.y));
  float blur = 0.08 + s.rough * 0.45;
  // Gold turns the blue of the sky into green; the eye forgives it, a picture does not.
  vec3 sky = skyMirror(normalize(R + vec3(0.0, 0.05, 0.0)), s.rough);
  sky = mix(sky, vec3(dot(sky, vec3(0.3, 0.6, 0.1))), 0.55);
  vec3 mirrored = mix(below, sky,
    smoothstep(-blur, blur, R.y + roofs));
  float a = s.rough * s.rough;
  vec3 H = normalize(uSun.xyz - to);
  float nh = max(dot(s.normal, H), 0.0);
  float d = nh * nh * (a * a - 1.0) + 1.0;
  float facing = max(dot(s.normal, uSun.xyz), 0.0);
  vec3 sun = facing > 0.0 ? uSunLight.rgb * facing * sunShare(v, s.normal, site) : vec3(0.0);
  float glint = min(a * a / (d * d * 4.0 * max(dot(uSun.xyz, H), 0.3) * (s.rough + 0.5)), 6.0);
  vec3 share = mirrorShare(s.f0, s.rough, max(-dot(to, s.normal), 0.0));
  return mirrored * share * seen + sun * (s.f0 * glint + s.albedo)
    + s.albedo * (vAmbient * site.open + uBounce.rgb * (1.0 - site.open)) * s.shade
    + s.f0 * lampLight(v + uEye.xyz, s.normal) * 0.5;
}
`;
