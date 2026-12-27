// Shallow damage in asphalt. The player sees the far cut face above
// a sunken bed of stone. The near lip occludes the bed at grazing angles.
export const BROKEN_ASPHALT = `
float chipped(vec2 q, float seed) {
  // Angular fractures on three scales. The seed belongs to the road cell.
  vec2 shift = vec2(0.13, -0.07) * sin(seed * 1.81);
  float r = mix(length(q), max(abs(q.x), abs(q.y)) * 1.12, 0.29);
  r += dot(q, shift);
  return r + (noise(q * 2.4 + seed) - 0.5) * 0.396
    + (noise(q * 7.7 - seed) - 0.5) * 0.185
    + (noise(q * 21.0 + seed) - 0.5) * 0.091;
}

// Fissures start on the broken edge. Vary their width, direction and
// length, and filter subpixel cracks instead of letting them sparkle.
float fractures(vec2 at, float edge, float seed, float radius, float px) {
  vec2 q = at + vec2(noise(at * 9.0 + seed), noise(at * 16.0 - seed)) * 0.084;
  float ray = atan(q.y, q.x) * (9.0 / 6.283185) + seed * 0.09;
  float gap = abs(fract(ray) - 0.5) * 0.7 * radius;
  float reach = hash21(vec2(floor(ray), seed));
  float width = mix(0.002, 0.005, reach);
  float fade = 1.0 - smoothstep(0.02, 0.08 + 0.61 * reach, edge);
  return (1.0 - smoothstep(width, width + px, gap)) * fade * min(1.0, width * 2.3 / px);
}

void brokenAsphalt(inout Patch s, vec2 at, float px, vec4 slope) {
  float radius = vHole.z;
  float seed = vHole.x;
  vec2 m = at * radius;
  float wet = uHalo.w;
  float fill = smoothstep(0.12, 0.96, wet);
  float aa = clamp(0.47 * px / radius, 0.003, 0.105);
  float rim = chipped(at, seed);
  float fine = 1.0 - smoothstep(0.008, 0.039, px);
  // Inside an opaque pool, the gravel, lip and cracks cannot contribute.
  // Stop before fetching scans or projecting the bottom onto the far wall.
  float line = mix(0.12, 0.955, sqrt(fill));
  s.water = smoothstep(0.02, 0.52, fill) * (1.0 - smoothstep(line - aa, line + aa, rim));
  if (s.water >= 1.0 && dot(at, at) < 1.43 * 1.43) {
    s.alpha = 1.0;
    return;
  }
  float grit = mix(0.5, noise(m * 62.0 + seed), fine);
  float edge = rim - 1.0 + 0.045 * (grit - 0.5);
  float inside = 1.0 - smoothstep(-aa, aa, edge);
  float lip = 1.0 - smoothstep(0.015, 0.094 + aa, abs(edge));
  float chips = smoothstep(0.68, 0.81, grit) * (1.0 - smoothstep(0.03, 0.42, edge));
  float cracks = edge > -0.02 ? fractures(at, edge, seed, radius, px) : 0.0;
  s.alpha = max(max(inside, lip * 0.77), max(0.9 * chips, cracks * 0.89));
  s.alpha *= 1.0 - smoothstep(1.43, 1.63, length(at));
  if (s.alpha < 0.002) discard;

  // Shift only the bottom of the depression. The location and depth
  // come from the same road cell used by the tyres and suspension.
  vec2 slide = vPlace.xz / max(-dot(vPlace, s.normal), 0.025) * vHole.y;
  vec2 low = at + slide * min(1.0, 1.16 / max(length(slide), 0.001));
  float farRim = chipped(low, seed);
  float wall = smoothstep(0.95 - aa, 1.028 + aa, farRim);
  // Keep the broken asphalt registered to the road. Only the base
  // shifts against the rim, so its stones cannot smear up the cut.
  vec2 root = vec2(0.71, 0.39) * seed;
  vec2 bedAt = low * radius;
  float scale = 0.93 * SCAN_GRAVEL.y;
  vec2 uv = bedAt * scale + root;
  vec3 rock = stone(uv, SCAN_GRAVEL.x, slope * scale);
  float dust = 0.26 + 0.54 * noise(low * 3.8 + seed);
  vec3 crust = stone(m * 1.18 + root, SCAN_GRAVEL.x, slope * 1.18);
#ifdef LEAN
  vec3 sand = vec3(0.14, 0.125, 0.103);
  float sunlit = 1.0;
#else
  vec3 sand = stone(bedAt * SCAN_DIRT_ROAD.y + seed, SCAN_DIRT_ROAD.x, slope * SCAN_DIRT_ROAD.y);
  vec2 bumps = textureGrad(uReliefs, vec3(uv, SCAN_GRAVEL.x), slope.xy * scale, slope.zw * scale).rg * 2.0 - 1.0;
  s.normal.xz += bumps * (0.53 - 0.25 * dust) * (1.0 - wall);
  // A low sun cannot reach the floor nearest the lip.
  vec2 towardSun = uSun.xz * (vHole.y / max(0.24, uSun.y));
  float sunlit = 1.0 - smoothstep(0.84, 1.06, length(low + towardSun) + (rim - length(at)));
#endif
  s.normal.xz -= at * wall * 0.78;
  float stain = noise(low * 4.7 - seed) * 0.5 + noise(low * 10.1 + seed) * 0.5;
  float settled = 0.54 + 0.55 * smoothstep(0.28, 0.65, stain);
  vec3 bed = mix(rock * vec3(0.6, 0.57, 0.55), sand * vec3(0.46, 0.45, 0.43), dust);
  float stoneTone = noise(m * 21.0 + seed) + 0.36 * grit;
  vec3 cut = crust * (0.26 + 0.24 * stoneTone);
  float open = 1.0 - smoothstep(0.59, 0.99, farRim);
  s.albedo = mix(bed * settled * (0.49 + 0.52 * open) * (0.56 + 0.44 * sunlit), cut, wall);
  s.shade = 0.61 + 0.38 * max(open, 1.0 - inside);
  float rimStone = clamp(max(chips, lip * (0.53 + 0.54 * grit)), 0.0, 1.0);
  s.albedo = mix(s.albedo, crust * (0.62 + 0.38 * grit), rimStone);
  s.albedo = mix(s.albedo, vec3(0.03, 0.028, 0.026), cracks);
  s.albedo *= 1.0 - 0.42 * wet;
  // Salt and thin dirty snow settle against the rim before the traffic clears it.
  float salt = uSeason.x * smoothstep(0.38, 0.72, grit * 0.5 + 0.5 * noise(at * 4.0));
  s.albedo = mix(s.albedo, vec3(0.41, 0.44, 0.47), salt * (0.37 + 0.44 * lip));
}
`;
