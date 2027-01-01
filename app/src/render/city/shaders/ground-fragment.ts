// Colour of everything that lies: roads, paving, soil and lawns. A pixel first decides what it is,
// then reads that one scanned surface, then gets what lies on top of it.
//
// Pictures read per pixel, light included: medium 11 (light 1, near sun 4, scan, relief, edges,
// noise 3; by night 1 more for lamps), phones 3 (light, scan, edges). `layCover` comes on top.
//
// Two programs share this text, so that neither has to keep room for the other: ONLY_SEALED draws
// asphalt, markings and pavements, ONLY_SOIL all the rest (the vertex shader drops what is not its own).
import { WINTER_SEALED_GLSL, WINTER_SOIL_GLSL } from './ground/winter-glsl';
import { underDeckGlsl } from '../ground/high-decks';
import { ROAD_UV_M, WALK, WALK_UV_M, WIDTH_STEPS } from '../ground/ribbons';
import { GROUND_MAP_GLSL } from '../ground-map/ground-map-glsl';
import { LAY_COVER_GLSL } from '../ground-map/lay-cover-glsl';
import { LAND_GLSL } from '../horizon/land-glsl';
import { LOOK_KIND } from '../look-kinds';
import { STREET_GLSL } from '../street-sampling';
import { BANK_GLSL } from '../water/shore-glsl';
import { FRAGMENT_HEAD } from './fragment-kit';
import { PAINT_GLSL } from './ground/paint-glsl';
import { ASPHALT_GLSL } from './ground/asphalt-glsl';
import { GREEN_GLSL, GREEN_TINT_GLSL } from './ground/green-glsl';
import { GROUND_KIT_GLSL, GROUND_NOISE_GLSL, closeScale } from './ground/ground-kit';
import { EARTH_GLSL, WALKED_GLSL } from './ground/walked-glsl';

/** Side of a slab of the scan `paving_slabs`, m. */
const SLAB_M = 0.5;
const SLABS_PER_SCAN = 5;
/** Metres of a picture of setts, as in the set of the town that has them. */
const SETTS_M = 3;

export const GROUND_FRAGMENT = `${FRAGMENT_HEAD}
${GROUND_KIT_GLSL}
${GREEN_TINT_GLSL}
${GREEN_GLSL}
${EARTH_GLSL}
#ifdef ONLY_SEALED
${ASPHALT_GLSL}
${PAINT_GLSL}
${WALKED_GLSL}
${WINTER_SEALED_GLSL}
#ifndef LEAN
${STREET_GLSL}
// Replace only the occluded part of the reflected sky. The colour and
// brightness of open sky, street lamps and the headlights stay unchanged.
vec3 rainMirror(Surface s, Site site, vec3 P, float wet) {
  vec3 ray = normalize(vPlace);
  vec3 R = reflect(ray, s.normal);
  vec3 sky = skyMirror(R, s.rough);
  vec3 reflected = streetMirror(R, P, sky, s.rough);
  vec3 share = mirrorShare(s.f0, s.rough, max(-dot(s.normal, ray), 0.0));
  float reach = 1.0 - smoothstep(10.0, 30.0, length(P - uStreetAt.xyz));
  float gloss = 1.0 - smoothstep(0.4 * MATTE_FROM, MATTE_FROM, s.rough);
  return (reflected - sky) * share * mix(0.3, 1.0, site.open) * s.shade
    * gloss * reach * smoothstep(0.35, 0.85, wet);
}
#endif
#else
${GROUND_MAP_GLSL}
${LAY_COVER_GLSL}
${BANK_GLSL}
${LAND_GLSL}
${WINTER_SOIL_GLSL}
#endif

#ifndef LEAN
/** Bends the normal by the relief of the scan and by the lean of a slab. */
void bend(inout Surface s, vec2 uv, float layer, float strength, vec2 tilt, bool turned, float distance) {
  vec2 relief = texture(uReliefs, vec3(uv, layer)).rg;
  float near = 1.0 - smoothstep(uMisc.y * 0.4, uMisc.y, distance);
  vec3 T = vec3(1.0, 0.0, 0.0);
  if (turned) {
    // The picture runs along the street: which way that is, two neighbouring pixels tell.
    vec2 ux = dFdx(uv), uy = dFdy(uv), px = dFdx(vPlace.xz), py = dFdy(vPlace.xz);
    vec2 t = px * uy.y - py * ux.y;
    T = normalize(vec3(t.x, 0.0, t.y) * sign(ux.x * uy.y - uy.x * ux.y) + vec3(1e-6, 0.0, 0.0));
  }
  vec3 B = turned ? vec3(-T.z, 0.0, T.x) : vec3(0.0, 0.0, 1.0);
  vec2 by = (relief * 2.0 - 1.0) * near * strength + tilt;
  s.normal = normalize(s.normal + T * by.x + B * by.y);
}
#endif

/** Rain: water darkens what is porous, fills the hollows and mirrors the sky. */
void soak(inout Surface s, float wet, float hollow, bool sealed) {
  float film = sealed ? 1.0 - smoothstep(0.38, 0.47, hollow + 0.4 * (1.0 - wet)) : 0.0;
  s.albedo *= mix(1.0, sealed ? 0.52 : 0.62, wet);
  s.rough = mix(s.rough, sealed ? 0.3 : 0.6, wet);
  s.rough = mix(s.rough, 0.04, film);
  s.albedo *= 1.0 - 0.45 * film;
  s.normal = normalize(mix(s.normal, vNormal, max(film, 0.4 * wet)));
}

void main() {
  int kind = int(vLook.y + 0.5);
  float distance = length(vPlace);
  vec3 P = vPlace + uEye.xyz;
  vec2 across = fwidth(P.xz);
  float pixel = max(across.x, across.y);
  Edges e = edgesAt(P.xz, distance);
  Ground g = Ground(vTint.rgb, vTint.a, vec4(0.0), 0.35, vLook.z, vLook.x, 1.0, 0.0);
  vec2 tilt = vec2(0.0);
  far = farNoise(P.xz);

#ifdef ONLY_SEALED
  float ribbon = vMore.z * 255.0;
  bool isPaving = kind == ${LOOK_KIND.paving};
  bool isMain = kind == ${LOOK_KIND.mainRoad};
  bool table = kind == ${LOOK_KIND.raisedCrossing};
  bool isRoad = isMain || table || kind == ${LOOK_KIND.asphalt};
  bool isVerge = isPaving && ribbon > ${(WALK.slabs + WALK.verge) / 2}.0;
  bool laid = isPaving && !isVerge && ribbon > ${WALK.slabs / 2}.0;
  // Metres along the street and from its middle (roads) or from its edge (pavements).
  vec2 street = vec2(vUv.x, 1.0 - vUv.y) * (isPaving ? ${WALK_UV_M} : ${ROAD_UV_M.toFixed(1)});
  // Setts lie in rows across the street; a square without a street of its own keeps the axes of the map.
  bool rows = kind == ${LOOK_KIND.cobbles} && ribbon > 0.5;
  vec2 scanAt = laid ? street / ${(SLAB_M * SLABS_PER_SCAN).toFixed(1)}
    : rows ? vec2(-street.y, street.x) / ${SETTS_M.toFixed(1)} : vScan;
  vec2 closeAt = P.zx / (isPaving ? ${closeScale(false)} : ${closeScale(true)});
  bool dense = !isVerge;
  ${GROUND_NOISE_GLSL}
  if (isVerge) verge(g, street.y, e, slow, wide, close, pixel);
  else if (isPaving)
    slabs(g, scanAt * ${SLABS_PER_SCAN}.0, laid ? street.y : 9.0, pixel, e, slow, wide, close, tilt);
  else if (kind == ${LOOK_KIND.cobbles})
    // Stones polished by wheels, dust between them.
    g.tint *= 1.0 + 0.3 * (wide.r - 0.5) + 0.2 * (close.r - 0.5) + 0.16 * (slow - 0.5);
  else {
    float halfWidth = isRoad ? ribbon / ${WIDTH_STEPS}.0 : 0.0;
    asphalt(g, street, halfWidth, pixel, e, slow, wide, close, isMain || halfWidth > 5.0);
    if (isRoad && !table) {
      float exact = halfWidth - abs(street.y);
      float d = halfWidth > 0.0 && abs(exact - e.asphalt) < 0.35 ? exact : e.asphalt;
      if (d < 2.0 && e.near > 0.0)
        asphaltEdge(g, max(d, 0.0), e, wide, close, halfWidth > 0.0 ? street : P.xz, slow, pixel,
          isMain ? ASPHALT_MAIN : ASPHALT_OLD, isMain);
    } else if (!table) g.paint = 1.0;
  }
#else
  const bool dense = false;
  const bool laid = false;
  const bool rows = false;
  vec2 scanAt = vScan;
  vec2 closeAt = P.zx / ${closeScale(false)};
  ${GROUND_NOISE_GLSL}
  bool kept = kind == ${LOOK_KIND.lawn};${underDeckGlsl()}
  if (kept || kind == ${LOOK_KIND.meadow})
    green(g, e, slow, wide, close, pixel, kept ? 1.0 : 0.0);
  else if (kind == ${LOOK_KIND.earth}) earth(g, e, slow, wide, close, pixel);
  else if (kind == ${LOOK_KIND.gravel}) gravel(g, slow, wide, close, pixel);
  else soil(g, slow, wide, close, pixel, kind == ${LOOK_KIND.soil});
#endif

  vec4 scan = texture(uColours, vec3(scanAt, g.layer));
  vec3 albedo = scan.rgb * g.tint;
  // Grit of the scan still shows through a thin film.
  float grit = clamp(dot(albedo, vec3(0.333)) / 0.16, 0.5, 1.6);
  albedo = albedo * (1.0 - g.film.a) + g.film.rgb * mix(1.0, grit, g.grain);
#ifdef ONLY_SEALED
  if (table) crossingPaint(g, albedo, P.xz, close, wide, pixel, street, ribbon / ${WIDTH_STEPS}.0);
  else if (g.paint > 0.0) {
    // The local coordinates run from -1 to 1 across and along a dash.
    vec2 inset = (1.0 - abs(vUv)) * vec2(1.7, 0.073);
    float edge = abs(ribbon - 1.0) < 0.5 ? min(inset.x, inset.y) : 1.0;
    roadPaint(g, albedo, P.xz, close, wide, pixel, edge, PAINT_TONE);
  }
#endif
  Surface s = Surface(albedo, g.rough, normalize(vNormal), vMore.x * g.shade * scan.a, vec3(0.04));
#ifndef LEAN
  bend(s, scanAt, g.layer, g.bump * (1.0 - 0.5 * g.film.a), tilt, laid || rows, distance);
#endif
#ifdef ONLY_SOIL
  // Far away and outside the town open ground wears the far land (horizon/land-glsl.ts).
  if (kept || kind == ${LOOK_KIND.meadow} || kind == ${LOOK_KIND.soil})
    s.albedo = onLand(s.albedo, P.xz, distance);
  // Yards, gardens and drives lie on lawns and meadows.
  if (kept || kind == ${LOOK_KIND.meadow}) {
    layCover(s, P, distance);
    if (vMore.y < 1.5) wetBank(s, P.xz, distance);
  }
#endif
  float wet = max(uHalo.w, uGroundMode.y);
  if (wet > 0.0) soak(s, wet, wide.r * 0.6 + close.r * 0.4, dense);
  if (uSeason.x > 0.0) {
    winterDone = true;
#ifdef ONLY_SEALED
    if (isPaving) winterWalk(s, P.xz, isVerge, street.y, close);
    else if (kind == ${LOOK_KIND.marking}) winterPaint(s, P.xz);
    else winterRoad(s, street, isRoad ? ribbon / ${WIDTH_STEPS}.0 : 0.0, isMain, P.xz, pixel, wide, close);
#else
    int road = kind == ${LOOK_KIND.gravel} ? 2 : kind == ${LOOK_KIND.earth} ? 1 : 0;
    winterSoil(s, P.xz, road, e, wide, close);
#endif
  }
  Site site = siteAt(P, s.normal);
  vec3 glow = vGlow;
#ifdef ONLY_SEALED
#ifndef LEAN
  if (wet > 0.35 && uStreetAt.w > 0.5 && s.rough < 0.4 && distance < 34.0 && uSeason.x == 0.0)
    glow += rainMirror(s, site, P, wet);
#endif
  // Glass beads in the paint send light back to where it came from.
  if (g.paint > 0.0 && uSun.w > 0.0) glow += g.paint * 0.5 * lampLight(P, s.normal);
#endif
  colour = finish(s, site, glow);
}`;
