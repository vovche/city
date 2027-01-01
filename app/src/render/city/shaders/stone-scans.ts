// The scans of old stone, laid so that a wall of a hundred metres shows no repeat and a cliff no
// edges of its triangles. Only for a town that brings these scans (surface-library.ts), and not on
// phones: there one read of the scan stays, and the wear of stone-wear.ts does the rest.

/** Metres over which one kind of masonry gives way to the next: ragged, about a stone wide. */
const SEAM = 0.05;

export const STONE_SCANS = `
#if defined(SCAN_LIMESTONE_ROCK) && defined(SCAN_LIMESTONE_SLAB) && !defined(LEAN) && !defined(CUT)
#define TOWN_STONE
/** Relief of a scan at uv as a bend of the normal, faded like that of wallRelief. */
vec2 stoneBend(vec2 uv, vec4 grad, float layer, float distance) {
  if (distance > uMisc.y) return vec2(0.0);
  float level = 0.5 * log2(max(dot(grad.xy, grad.xy), dot(grad.zw, grad.zw)) + 1e-12) + RELIEF_LEVELS - 0.5;
  float near = 1.0 - smoothstep(uMisc.y * 0.55, uMisc.y, distance);
  return (textureLod(uReliefs, vec3(uv, layer), max(level, 0.0)).rg * 2.0 - 1.0) * near;
}

/** Four centuries of repairs: patches of the same masonry laid elsewhere, and of thin split slabs. */
void masonryPatches(inout Surface s, Wall w, Coat coat, vec4 grad, vec3 P) {
  float ragged = 0.06 * (noise(vec2(dot(P.xz, vec2(1.3, 1.1)), P.y * 2.3) * 1.7) - 0.5);
  float slabs = noise(P.xz * 0.11 + vec2(P.y * 0.13, 5.0)) + ragged;
  float moved = noise(P.xz * 0.17 + vec2(31.0, P.y * 0.21)) + ragged;
  float slabShare = smoothstep(0.66 - ${SEAM}, 0.66 + ${SEAM}, slabs);
  float share = max(slabShare, smoothstep(0.5 - ${SEAM}, 0.5 + ${SEAM}, moved));
  if (share < 0.004) return;
  float layer = coat.layer;
  vec2 uv = coat.uv + vec2(0.43, 0.29);
  vec3 tint = coat.tint;
  // One more read, whichever of the two it is.
  if (slabShare > 0.5) {
    float ratio = SCAN_LIMESTONE_SLAB.y / SCAN_STONE_RUBBLE.y;
    bool own = abs(coat.layer - SCAN_LIMESTONE_SLAB.x) < 0.5;
    layer = own ? SCAN_STONE_RUBBLE.x : SCAN_LIMESTONE_SLAB.x;
    tint *= own ? MEAN_LIMESTONE_SLAB / MEAN_STONE_RUBBLE : MEAN_STONE_RUBBLE / MEAN_LIMESTONE_SLAB;
    ratio = own ? 1.0 / ratio : ratio;
    uv = coat.uv * ratio;
    grad *= ratio;
  }
  vec4 other = textureGrad(uColours, vec3(uv, layer), grad.xy, grad.zw);
  s.albedo = mix(s.albedo, other.rgb * tint, share);
  cavity = mix(cavity, other.a, share);
  vec2 bend = stoneBend(uv, grad, layer, w.distance);
  s.normal = normalize(mix(s.normal, normalize(w.N + w.T * bend.x + cross(w.N, w.T) * bend.y), share));
}

/** From afar the courses of the scan would draw its repeat over a whole bastion: there they calm down,
    and tones as wide as a house, slanted across the courses, take over. */
void masonryAfar(inout Surface s, Wall w, Coat coat, vec3 P) {
  float far = smoothstep(0.025, 0.12, max(w.px.x, w.px.y));
  bool slab = abs(coat.layer - SCAN_LIMESTONE_SLAB.x) < 0.5;
  s.albedo = mix(s.albedo, coat.tint * (slab ? MEAN_LIMESTONE_SLAB : MEAN_STONE_RUBBLE), 0.55 * far);
  vec2 slant = vec2(dot(P.xz, vec2(0.8, 0.6)) + 0.4 * P.y, dot(P.xz, vec2(-0.6, 0.8)) + P.y);
  float wide = noise(slant * 0.075) * 0.6 + noise(slant * 0.21 + 9.0) * 0.4;
  s.albedo *= mix(1.0, 0.66 + 0.68 * wide, 0.5 + 0.5 * far);
}

/** The cliff from the south and from the east at once, by the place in the world: beds run on from
    facet to facet. A second read four times as large hides the repeat and carries the far view. */
void cliffScan(inout Surface s, Wall w, Coat coat, vec3 P, vec3 stepX, vec3 stepY) {
  float scale = SCAN_LIMESTONE_ROCK.y, layer = coat.layer;
  vec2 share = pow(abs(w.N.xz), vec2(4.0)) + 1e-5;
  share /= share.x + share.y;
  // The beds dip and swell a little.
  float sag = 0.8 * noise(P.xz * 0.035);
  vec3 colour = vec3(0.0);
  float open = 0.0;
  s.normal = w.N;
  for (int k = 0; k < 2; k++) {
    float part = k == 0 ? share.x : share.y;
    if (part < 0.03) continue;
    vec2 uv = vec2(k == 0 ? P.z : P.x, -P.y - sag) * scale;
    vec4 grad = vec4(k == 0 ? stepX.z : stepX.x, -stepX.y, k == 0 ? stepY.z : stepY.x, -stepY.y) * scale;
    vec4 near = textureGrad(uColours, vec3(uv, layer), grad.xy, grad.zw);
    vec4 wide = textureGrad(uColours, vec3(uv * 0.27 + 0.37, layer), grad.xy * 0.27, grad.zw * 0.27);
    float large = dot(wide.rgb, vec3(0.3, 0.6, 0.1)) / dot(MEAN_LIMESTONE_ROCK, vec3(0.3, 0.6, 0.1));
    colour += part * near.rgb * mix(1.0, large, 0.65);
    open += part * near.a * mix(1.0, wide.a, 0.5);
    vec2 bend = stoneBend(uv, grad, layer, w.distance) * part;
    s.normal += w.T * bend.x * sign(k == 0 ? w.T.z : w.T.x) + cross(w.N, w.T) * bend.y;
  }
  s.normal = normalize(s.normal);
  s.albedo = colour * coat.tint;
  cavity = open;
}
#endif
`;
