// Old stone out of doors: walls of field stone and the bare limestone of a canyon. Both are drawn by
// the place in the world, so neither shows the repeat of its scan nor the edges of its triangles.

export const STONE_WEAR = `
/** Smooth 0..1 along one line, about one wave per unit. */
float wave(float x, float salt) {
  float i = floor(x), f = x - i;
  return mix(hash21(vec2(i, salt)), hash21(vec2(i + 1.0, salt)), f * f * (3.0 - 2.0 * f));
}

/** Smooth 0..1 over the plan of a wall, \`f\` waves to a metre, drifting \`g\` times to a metre of height. By
    the place alone: a tangent of the wall would jump at every turn of its facets. */
float field(vec3 P, float f, float g) {
  return noise(P.xz * f + 1.6 * vec2(wave(P.y * g, 1.7), wave(P.y * g, 4.1)));
}

/** Small spots 0..1 on a wall of any direction, \`f\` to a metre. */
float grain(vec3 P, float f) {
  vec2 lift = P.y * f * vec2(0.83, 0.61);
  return noise(P.xz * f + lift) * noise(P.xz * f * 1.27 - lift.yx * 1.3 + 7.0);
}

/** height: above the ground, m. */
void masonryWear(inout Surface s, Wall w, vec3 P, float height, bool upright) {
  float px = max(w.px.x, w.px.y);
  // Repairs of four centuries: patches some metres wide, each of its own stone.
  float broad = field(P, 0.16, 0.3) * 0.6 + noise(P.xz * 0.05 + P.y * 0.09) * 0.4;
  float spot = 0.5;
  if (px < 0.5) spot = mix(0.5, field(P, 0.7, 1.1), 1.0 - smoothstep(0.15, 0.5, px));
  float course = field(P, 0.045, 0.55);
  float tone = 0.5 + 0.55 * broad + 0.3 * spot + 0.22 * course;
  vec3 warm = mix(vec3(0.95, 0.97, 1.02), vec3(0.88, 0.96, 1.18), smoothstep(0.3, 0.7, spot * 0.5 + broad * 0.5));
#ifdef SCAN_LIMESTONE_ROCK
  // Podolian limestone: pale, and yellowish where the weather has not greyed it.
  warm = mix(vec3(1.17, 1.12, 1.02), vec3(1.12, 1.12, 1.12), smoothstep(0.3, 0.7, spot * 0.5 + broad * 0.5));
#endif
  s.albedo *= tone * warm;
  if (!upright) {
    // Crests and ledges: earth and dry grass between the stones.
    float turf = smoothstep(0.42, 0.7, noise(P.xz * 0.9) * 0.6 + broad * 0.4);
    s.albedo = mix(s.albedo, vec3(0.1, 0.105, 0.045), 0.55 * turf);
    return;
  }
  // Water runs from the crest here and there: dark tongues of uneven width, frayed at their ends.
  float tongue = field(P, 0.5, 0.05) * 0.6 + field(P, 1.7, 0.12) * 0.4;
  float stain = smoothstep(0.52, 0.9, tongue * 0.7 + broad * 0.45);
  s.albedo *= mix(vec3(1.0), vec3(0.52, 0.51, 0.49), 0.7 * stain);
  // Moss and yellow lichen where it stays damp.
  float damp = 1.0 - smoothstep(0.2, 2.6, height);
  float moss = smoothstep(0.62, 0.85, spot * 0.55 + broad * 0.45 + 0.16 * damp);
  s.albedo = mix(s.albedo, vec3(0.115, 0.12, 0.05), 0.4 * moss);
  s.albedo *= mix(1.0, 0.7, damp * (0.4 + 0.6 * spot));
  // Tufts of grass and small bushes root in the joints.
  float tuft = 0.12;
  if (px < 0.4) tuft = mix(smoothstep(0.4, 0.58, grain(P, 2.3)), tuft, smoothstep(0.12, 0.4, px));
  s.albedo = mix(s.albedo, vec3(0.05, 0.063, 0.024), 0.75 * tuft * smoothstep(0.42, 0.68, broad));
}

/** Beds of limestone lie level through the whole canyon: thick pale ones, thin dark ones between. */
void rockFace(inout Surface s, Wall w, vec3 P) {
  float up = max(w.N.y, 0.0);
  float px = max(w.px.x, w.px.y);
  float sag = 0.9 * noise(P.xz * 0.035) + 0.25 * noise(P.xz * 0.21);
  float y = P.y + sag;
  // Two scales of beds: banks of about 3 m, seen from everywhere, and slabs of about 0.6 m.
  float bank = wave(y * 0.42, 5.0);
  float slab = floor(y * 1.7), part = fract(y * 1.7);
#ifdef SCAN_LIMESTONE_ROCK
  // The scan has its own slabs and clefts.
  float near = 0.0;
#else
  float near = 1.0 - smoothstep(0.12, 0.45, px);
#endif
  // Under the hard banks softer rock has worn back: dark bands along the whole wall.
  float tone = (0.56 + 0.48 * bank) * mix(1.0, 0.55, smoothstep(0.62, 0.9, wave(y * 0.21, 8.0)));
  float broad = field(P, 0.06, 0.12);
  tone *= 0.8 + 0.42 * broad;
  if (near > 0.0) {
    float own = 0.5 * hash21(vec2(slab, 3.0)) + 0.5 * noise(P.xz * 0.23 + slab * 5.3);
    tone *= mix(1.0, 0.8 + 0.4 * own, near);
    // The joint under a slab: open in some places, closed in others.
    float open = smoothstep(0.35, 0.75, noise(P.xz * 0.35 + slab * 3.1));
    float joint = 1.0 - smoothstep(0.04, 0.13 + px * 1.2, min(part, 1.0 - part));
    tone *= 1.0 - 0.62 * joint * open * near;
    // Broken faces: chips, pits and thin seams within a slab.
    tone *= mix(1.0, 0.72 + 0.95 * grain(P, 1.9), near);
    float seam = abs(fract(y * 5.3 + 0.7 * noise(P.xz * 0.8)) - 0.5);
    tone *= 1.0 - 0.3 * (1.0 - smoothstep(0.02, 0.1, seam)) * (1.0 - smoothstep(0.02, 0.09, px)) * open;
    // Upright clefts through some of the banks: they wind, and stop where a bank ends.
    float block = floor(y * 0.42);
    float cleft = abs(noise(P.xz * 0.24 + block * 3.7 + 0.12 * noise(vec2(y * 1.4, block))) - 0.5);
    tone *= 1.0 - 0.6 * near * (1.0 - smoothstep(0.008, 0.03 + px * 0.12, cleft));
  }
  s.albedo *= tone * mix(vec3(1.02, 0.99, 0.92), vec3(0.95, 0.99, 1.02), broad);
  // Soot of lichen and running water from the rim down.
  float run = field(P, 0.55, 0.05) * 0.7 + field(P, 0.13, 0.03) * 0.45;
  s.albedo *= mix(vec3(1.0), vec3(0.42, 0.42, 0.41), 0.8 * smoothstep(0.55, 0.85, run) * (1.0 - up));
  // Bushes and moss root in the soft bands, grass holds on every ledge.
  float root = smoothstep(0.6, 0.8, field(P, 0.16, 0.5) * 0.6 + field(P, 0.9, 1.3) * 0.4);
  s.albedo = mix(s.albedo, vec3(0.06, 0.075, 0.025), 0.75 * root);
  float green = smoothstep(0.3, 0.62, up + 0.35 * (noise(P.xz * 0.6) - 0.5));
  s.albedo = mix(s.albedo, vec3(0.075, 0.1, 0.03), 0.85 * green);
}
`;
