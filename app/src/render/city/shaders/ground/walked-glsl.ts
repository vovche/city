// Where people walk: slabs, trodden paths and the verges of small streets.
import { deckWalkGlsl } from '../../ground/high-decks';

export const EARTH_GLSL = `
/** A path or a dirt road: bare in the middle, grass closes in from the sides. */
void earth(inout Ground g, Edges e, float slow, vec4 wide, vec4 close, float pixel) {
  float inside = mix(2.0, e.earth, e.near * step(0.02, e.share.b));
  float walked = smoothstep(0.1, 0.9, inside + 0.3 * (close.r - 0.5));
  g.tint *= mix(0.8, 1.06, walked) * (1.0 + 0.26 * (wide.r - 0.5) + 0.2 * (close.r - 0.5));
  // Beside asphalt and slabs nothing grows in, only dust goes over.
  float open = 1.0 - smoothstep(0.05, 0.3, e.share.r + e.share.g);
  float edges = open * e.near * (1.0 - smoothstep(0.15, 0.7, pixel));
  float ragged = close.b * 0.55 + close.r * 0.45;
  // The same border as in \`green\`, seen from the other side.
  float bare = mix(1.0, 1.0 - smoothstep(-0.4, 0.28, -inside), edges);
  float soft = 0.05 + pixel;
  float grown = 1.0 - smoothstep(ragged - soft, ragged + soft, bare);
  meet(g, EARTH_TONE, OTHER_LAWN, LAWN_TONE * greenTint(far, 0.5) * (0.8 + 0.4 * close.b), grown);
}
`;

export const WALKED_GLSL = `
/** A trodden verge in place of a pavement: aside = metres from the asphalt. */
void verge(inout Ground g, float aside, Edges e, float slow, vec4 wide, vec4 close,
    float pixel) {
  float path = (aside - 1.0 - 0.35 * (wide.b - 0.5)) / 0.42;
  float walked = exp(-path * path);
  float grit = 1.0 - smoothstep(0.1, 0.55, aside + 0.3 * (close.r - 0.5));
  float grass = 0.78 - 0.75 * walked - 0.6 * grit + 0.5 * (wide.r - 0.5) + 0.2 * (slow - 0.5);
  // On the side of the lawn the border of the ribbon must not show.
  grass += 0.9 * smoothstep(1.15, 1.55, aside + 0.2 * (close.r - 0.5));
  float ragged = close.b * 0.6 + close.r * 0.4;
  float soft = 0.05 + pixel;
  float grown = smoothstep(ragged - soft, ragged + soft, grass);
  // The ribbon has no scan of its own for this: it is always one of the two others.
  vec3 green = LAWN_TONE * greenTint(far, 0.4) * (0.75 + 0.5 * close.b);
  vec3 bare = EARTH_TONE * mix(0.84, 1.06, walked) * (0.88 + 0.24 * close.r);
  bool isGreen = grown > 0.5;
  g.layer = uOther[isGreen ? OTHER_LAWN : OTHER_EARTH].a;
  g.tint = mix(bare, green, grown) * (isGreen ? uOther[OTHER_LAWN].rgb / LAWN_TONE
    : uOther[OTHER_EARTH].rgb / EARTH_TONE);
}

/** Slabs. uv: slabs along and across; aside: metres from the asphalt, or 9 when unknown. */
void slabs(inout Ground g, vec2 uv, float aside, float pixel, Edges e, float slow, vec4 wide,
    vec4 close, out vec2 tilt) {
  vec2 slab = floor(uv);
  float own = hash21(slab + 17.0);
  float other = hash21(slab + 71.0);
  float single = 1.0 - smoothstep(0.08, 0.3, pixel); // one slab is still a few pixels wide
  g.tint *= 1.0 + 0.24 * (wide.r - 0.5) + 0.14 * (close.r - 0.5) + 0.2 * (own - 0.5) * single;
  // A few are new, a few old and dark, a few stand crooked.
  g.tint *= mix(1.0, own > 0.955 ? 1.28 : own < 0.05 ? 0.72 : 1.0, single);
  tilt = other > 0.82 ? (vec2(own, fract(other * 31.0)) - 0.5) * 0.11 * single : vec2(0.0);
  g.shade *= 1.0 - 0.12 * step(0.82, other) * single;

  // Dust, then grass in the joints and over the rim on the side of the lawn.
  float px = max(fwidth(aside), 0.004);
  float lawnSide = clamp(1.0 - e.share.r - e.share.g - e.share.b, 0.0, 1.0);
  float inside = mix(2.0, e.slabs, e.near * step(0.08, lawnSide));${deckWalkGlsl()}
  vec2 joint = abs(fract(uv) - 0.5);
  float seam = smoothstep(0.455, 0.49, max(joint.x, joint.y)) * single;
  float weeds = smoothstep(0.42, 0.7, close.r * 0.6 + close.b * 0.4 + 0.35 * (0.6 - inside));
  cover(g, LAWN_TONE * (0.7 + 0.5 * close.b), seam * weeds * 0.85);
  cover(g, SAND_FILM * 0.85, 0.3 * smoothstep(0.45, 0.8, wide.b * 0.5 + close.r * 0.5));
  float grass = (0.01 + 0.2 * close.r * close.r + 0.14 * close.b) * (1.0 - smoothstep(0.15, 0.6, pixel));
  float grown = smoothstep(-borderWidth(pixel), borderWidth(pixel), grass - inside);
  if (grown > 0.0) {
    bool isGreen = close.b > 0.4;
    meet(g, SLAB_TONE, isGreen ? OTHER_LAWN : OTHER_EARTH, isGreen
      ? LAWN_TONE * greenTint(far, 0.7) * (0.75 + 0.45 * close.b)
      : EARTH_TONE * (0.75 + 0.35 * close.r), grown);
    g.film *= 1.0 - grown;
    tilt *= 1.0 - grown;
  }
  // The dark joint behind the kerb.
  float kerb = 1.0 - smoothstep(0.015, 0.03 + px, aside);
  cover(g, vec3(0.05, 0.046, 0.04), 0.7 * kerb * e.near * step(px, 0.1));
}
`;
