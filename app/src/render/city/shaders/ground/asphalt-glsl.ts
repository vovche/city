// Asphalt of a small town: faded, patched, cracked, dusty at the edge. Everything that belongs to
// the street runs along it; everything older than the street lies on the map.
export const ASPHALT_GLSL = `
/** Kerb, gutter, dust or crumbled edge: d metres to the edge of the asphalt, from inside. */
void asphaltEdge(inout Ground g, float d, Edges e, vec4 wide, vec4 close, vec2 along,
    float slow, float pixel, vec3 own, bool main) {
  float outside = max(1.0 - e.share.r, 0.02);
  float kerbed = smoothstep(0.3, 0.5, e.share.g / outside) * (1.0 - uGroundMode.x);
  float px = max(fwidth(d), 0.004);
  float grime = close.b * 0.6 + close.r * 0.4;
  // Dust and sand gather along the edge, in tongues.
  float reach = mix(0.35, 1.5, close.r * wide.b * 2.0) * mix(1.35, 0.8, kerbed);
  float dust = (1.0 - smoothstep(0.0, reach, d)) * mix(0.75, 0.5, kerbed);
  cover(g, SAND_FILM * 0.92, dust * (0.55 + 0.7 * grime) * e.near);

  // Without a kerb the asphalt breaks off: earth and grass come up in its place.
  float broken = (0.04 + 0.42 * close.r * close.r + 0.16 * close.b) * (1.0 - kerbed) * e.near;
  broken *= 1.0 - smoothstep(0.15, 0.6, pixel);
  float gone = smoothstep(-borderWidth(pixel), borderWidth(pixel), broken - d);
  if (gone > 0.0) {
    bool weeds = close.b + 0.3 * wide.r > 0.68 + 1.6 * d;
    meet(g, own, weeds ? OTHER_LAWN : OTHER_EARTH, weeds
      ? LAWN_TONE * greenTint(far, 0.3) * (0.7 + 0.5 * close.b)
      : EARTH_TONE * (0.8 + 0.35 * close.b), gone);
    g.film *= 1.0 - 0.7 * gone;
    // The broken rim stands a few centimetres above the earth.
    g.shade *= 1.0 - 0.3 * gone * (1.0 - smoothstep(0.0, 0.06, broken - d));
  }
  if (kerbed > 0.0) {
    float fine = kerbed * (1.0 - smoothstep(0.03, 0.16, px)) * e.near;
    float stone = 1.0 - smoothstep(0.16 - px, 0.16 + px, d);
    float gutter = smoothstep(0.15 - px, 0.17, d) * (1.0 - smoothstep(0.2, 0.3 + px, d));
    // Blocks of one metre; on main streets the whitewash of the spring is still on them.
    float block = floor(along.x);
    float joint = 1.0 - smoothstep(0.008, 0.012 + px, abs(fract(along.x) - 0.5) - 0.484 + px * 0.5);
    float limed = main ? smoothstep(0.25, 0.6, hash21(vec2(floor(block / 5.0), 3.0)) - 0.5 * close.b + 0.3) : 0.0;
    vec3 tone = mix(KERB_TONE, vec3(0.62, 0.61, 0.57), limed) * (0.86 + 0.2 * hash21(vec2(block, 9.0)))
      * (0.8 + 0.35 * close.b);
    cover(g, vec3(0.045, 0.042, 0.037), gutter * 0.6 * fine);
    cover(g, tone, stone * fine);
    g.shade *= 1.0 - 0.35 * gutter * fine;
  }
}

/** road: metres along the street and from its middle; halfWidth 0 = not a street. */
void asphalt(inout Ground g, vec2 road, float halfWidth, float pixel, Edges e,
    float slow, vec4 wide, vec4 close, bool main) {
  // Blotches of 5 to 30 m, warmer where dust stays, bluer where rain washes.
  float fade = (wide.r - 0.5) * 0.42 + (slow - 0.5) * 0.26 + (close.r - 0.5) * 0.24;
  g.tint *= (1.0 + fade) * mix(vec3(0.97, 1.0, 1.045), vec3(1.035, 1.0, 0.945), wide.b);

  if (halfWidth > 0.0) {
    float off = abs(road.y);
    // Cars keep to lanes of about 3.6 m; narrow streets have one per direction.
    float lane = halfWidth < 4.2 ? halfWidth * 0.5 : halfWidth < 6.5 ? 2.2
      : (min(floor(off / 3.6), floor(halfWidth / 3.6) - 1.0) + 0.5) * 3.6;
    float x = off - lane;
    float track = (abs(x) - 0.76) / 0.3;
    // Stronger and weaker over tens of metres, never in blots.
    float run = far.b;
    float rolled = exp(-track * track) * (0.4 + 0.9 * run);
    float drop = x / 0.32;
    float oil = exp(-drop * drop) * (1.0 - 0.7 * run);
    float busy = main ? 1.0 : 0.7;
    g.tint *= 1.0 - busy * (0.17 * rolled + 0.12 * oil);
    g.rough -= 0.1 * rolled * busy;
  }
#ifndef LEAN
  // Plates between cracks: some were cut out and filled with fresh asphalt.
  float crack = close.g * CRACK_M;
  float fine = 1.0 - smoothstep(0.03, 0.14, pixel);
  float repaired = smoothstep(0.1, 0.07, close.a) * smoothstep(0.4, 0.55, slow * 0.5 + wide.r * 0.5)
    * smoothstep(0.985, 0.96, e.share.g + (1.0 - e.share.r));
  // The number of a plate changes in steps of a pixel of the noise; the crack hides them.
  repaired *= smoothstep(0.03, 0.075, crack + 0.02 * (close.b - 0.5));
  g.tint *= 1.0 - 0.3 * repaired;
  g.rough -= 0.05 * repaired;
  // Only some plates are open; where the noise is high the crack was sealed with tar.
  float open = smoothstep(0.5, 0.62, wide.r * 0.8 + slow * 0.25);
  float sealed = smoothstep(0.45, 0.6, wide.b);
  float width = mix(0.005, 0.016, sealed) + 0.03 * sealed * (close.b - 0.4);
  float line = (1.0 - smoothstep(width, width + max(pixel, 0.008), crack))
    * min(1.0, (width + 0.004) / (0.5 * pixel + 0.004));
  line *= max(open, repaired * 0.8) * fine;
  cover(g, vec3(0.036, 0.034, 0.031), line * mix(0.75, 0.9, sealed));
  g.rough -= 0.25 * line * sealed;
  g.bump *= 1.0 - 0.6 * line * sealed;

  if (halfWidth > 0.0 && fine > 0.0) {
    // The seam between two strips of asphalt opens first; frost cracks run across.
    float bow = wide.r - 0.5;
    float crumb = 0.05 * (close.b - 0.5);
    float seamed = smoothstep(0.42, 0.6, slow);
    float seam = abs(road.y - 0.3 - 0.7 * bow + crumb);
    float span = floor(road.x / 19.0);
    float place = (0.2 + 0.6 * hash21(vec2(span, halfWidth + 5.0))) * 19.0;
    float cut = abs(road.x - span * 19.0 - place - 1.1 * (wide.r - 0.5) - crumb);
    float cutHere = step(0.45, hash21(vec2(span, 31.0)));
    float tar = 0.004 + 0.02 * close.b * (0.5 + close.r);
    float aa = max(pixel, 0.008);
    float lines = max(seamed * (1.0 - smoothstep(tar, tar + aa, seam)),
      cutHere * (1.0 - smoothstep(tar * 0.8, tar * 0.8 + aa, cut)));
    lines *= min(1.0, (tar + 0.004) / (0.5 * pixel + 0.004)) * fine;
    cover(g, vec3(0.036, 0.034, 0.031), lines * 0.85);
    g.rough -= 0.2 * lines;
  }

  if (main && halfWidth > 0.0) {
    // Manholes: one in most stretches of 37 m, near the middle of a lane.
    float stretch = floor(road.x / 37.0);
    float luck = hash21(vec2(stretch, halfWidth));
    vec2 at = vec2((fract(luck * 7.0) * 0.6 + 0.2) * 37.0, (luck > 0.35 ? 1.2 : -1.5) + luck);
    vec2 to = vec2(road.x - stretch * 37.0, road.y) - at;
    float r = length(to);
    if (luck < 0.7 && r < 0.55 && pixel < 0.12) {
      float rim = pixel + 0.01;
      float lid = 1.0 - smoothstep(0.31 - rim, 0.31, r);
      float slot = 1.0 - smoothstep(0.0, 0.012 + pixel, abs(r - 0.325));
      vec2 grid = abs(fract(to / 0.07) - 0.5);
      float ribs = mix(step(0.32, max(grid.x, grid.y)), 0.4, smoothstep(0.01, 0.04, pixel));
      cover(g, vec3(0.085, 0.072, 0.06), 1.0 - smoothstep(0.42, 0.52, r + 0.08 * close.b));
      cover(g, vec3(0.14, 0.12, 0.1) * (0.75 + 0.5 * ribs), lid);
      cover(g, vec3(0.02), slot * 0.85);
      g.rough = mix(g.rough, 0.6, lid);
    }
  }
#endif
}
`;
