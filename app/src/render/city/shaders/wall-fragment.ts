// Colour of everything that stands: walls, roofs, windows, posts, signs. CUT drops the holes of
// fences and leaves.
//
// Reads per pixel: one colour of a scan for everything that is not glass, one relief of it near by
// (except on phones), one picture where the map brings its own. Nearby windows can reflect the
// street. The scan is read outside of all branches so that its derivatives stay valid.
import { FACADE_STYLE_STEP } from '../facade-contract';
import { LOOK_KIND, SURFACE_TRAIT } from '../look-kinds';
import { STREET_GLSL } from '../street-sampling';
import { FRAGMENT_HEAD } from './fragment-kit';
import { STONE_SCANS } from './stone-scans';
import { STONE_WEAR } from './stone-wear';
import { WALL_ATLAS } from './wall-atlas';
import { WALL_FACADE } from './wall-facade';
import { WALL_GATES } from './wall-gates';
import { WALL_KIT } from './wall-kit';
import { WALL_WEAR } from './wall-wear';
import { WALL_WINDOW } from './wall-window';

export const WALL_FRAGMENT = `${FRAGMENT_HEAD}
${WALL_KIT}
#if !defined(CUT) && !defined(LEAN)
${STREET_GLSL}
#endif
${WALL_WINDOW}
${WALL_FACADE}
${WALL_ATLAS}
${WALL_WEAR}
#ifndef CUT
${STONE_SCANS}
${STONE_WEAR}
#endif
#ifdef CUT
${WALL_GATES}
uniform float uSoftEdges; // 1 when the screen has several samples per pixel
const float MESH_M = 0.12, THREAD_M = 0.007;
/** Share of a pixel that the threads of a goal net cover. Far threads stay about a pixel wide. */
float netShare(vec2 at, vec2 px) {
  vec2 wide = max(vec2(THREAD_M), min(px, 0.03) * 0.8);
  vec2 away = abs(fract(at / MESH_M) - 0.5) * MESH_M;
  vec2 share = clamp((wide * 0.5 - away) / px + 0.5, 0.0, 1.0);
  // Seen along its side a net has several threads in a pixel: their average.
  share = mix(share, wide / MESH_M, smoothstep(0.3, 0.8, px / MESH_M));
  return 1.0 - (1.0 - share.x) * (1.0 - share.y);
}
#endif
/** What stands in a wall: drawn after the reads of its scan, so that those keep few numbers alive.
 *  Iris runs half as many pixels at a time when a shader holds more than its registers. */
Pane drawOpenings(int kind, int kitCell, Wall w, inout Surface s, float seed, inout float sunny) {
  Opening o;
  o.share = 0.0;
  float melted = 0.0;
  vec2 doorAt = vec2(-9.0), doorSize = vec2(1.0);
  // Metres above the floor of a private house, -99 elsewhere; its painted corners.
  float up = -99.0, corner = 0.0;
  if (kind == ${LOOK_KIND.facade}) {
    float slot = floor(vLook.z + 0.5);
    float style = mod(slot, ${FACADE_STYLE_STEP}.0);
    Bay bay = facadeBay(w, vUv, style, floor(slot / ${FACADE_STYLE_STEP}.0), seed, s);
    o = bay.o;
    melted = bay.melted;
    doorAt = bay.doorAt;
    doorSize = bay.doorSize;
    if (style == STYLE_COTTAGE) up = (1.0 - vUv.y) * 3.0;
    if (bay.bandShare > 0.0) {
      s.albedo = mix(s.albedo, bay.band.rgb, bay.bandShare);
      s.rough = mix(s.rough, bay.band.a, bay.bandShare);
      smoothOver(s, w, bay.bandShare);
    }
  }
#ifndef CUT
  else if (kind == ${LOOK_KIND.kit}) {
    if (kitWindow(kitCell)) o = kitOpening(kitCell, w, vUv, seed);
    else if (kitDoor(kitCell)) {
      Opening door = kitOpening(kitCell, w, vUv, seed);
      doorAt = door.at;
      doorSize = door.size;
    } else kitPlinth(s,w,vUv,vMore.y,seed);
  } else if (kind == ${LOOK_KIND.house}) {
    House house = houseWall(vUv);
    o = houseWindow(house, seed);
    if (house.side < 0.5) doorAt = house.at - vec2(2.82, 0.85);
    doorSize = vec2(0.96, 2.14);
    up = house.at.y - 0.85;
    corner = 1.0 - within(house.at - vec2(0.42, -1.0), vec2(house.length - 0.84, 9.0), w.px);
  } else if (kind == ${LOOK_KIND.glass}) o = paneOpening(w, vUv, vLook.z, seed);
#endif
  bool isHouse = up > -90.0;
  vec3 trim = vec3(0.7);
  if (isHouse) {
    trim = trimPaint(seed);
    paintHouse(s, w, trim, up, corner);
  }
  if (doorAt.x > -1.0) drawDoor(doorAt, doorSize, w, s, seed);
  Pane pane = NO_PANE;
  if (o.share > 0.0) {
    if (isHouse) {
      if (isCarved(seed)) carvedWindow(o, w, s, seed);
      else dressWindow(o, w, s, trim, float(isShuttered(seed)));
    }
    if (kind != ${LOOK_KIND.glass}) {
      sillStreaks(o, w, s, 0.35);
#ifndef LEAN
      if (!isHouse && kind == ${LOOK_KIND.facade}) flashing(o,w,s);
#endif
    }
    pane = cutOpening(o, w, s, sunny, s.albedo * 0.8);
  }
  if (melted > 0.0) meltWindows(pane, o, w, melted);
  return pane;
}

void main() {
  int kind = int(vLook.y + 0.5);
  float distance = length(vPlace);
  vec3 N = normalize(gl_FrontFacing ? vNormal : -vNormal);
  Site site = siteAt(vPlace + uEye.xyz, N);
  bool upright = abs(vNormal.y) < 0.5;
  // Interpolation leaves noise in the last digits; numbers made of the seed must not see it.
  float seed = floor(vMore.z * 255.0 + 0.5) / 255.0;
  vec2 metres = vScan * 0.99 / max(fract(vLook.w), 0.01);
  int trait = int(floor(vLook.w));
#if !defined(CUT) || defined(LOOSE)
  // Under its lime a pole ages like any concrete.
  bool limed = trait == ${SURFACE_TRAIT.limed};
  if (limed) trait = ${SURFACE_TRAIT.panel};
#endif

  // First what the wall is made of: the place of the scan depends on it.
  Coat coat = Coat(vTint.rgb, vTint.a, vScan);
  bool picture = kind == ${LOOK_KIND.picture};
  int cell = 0;
  if (kind == ${LOOK_KIND.facade} || kind == ${LOOK_KIND.house}) {
    float style = kind == ${LOOK_KIND.house} ? STYLE_COTTAGE : mod(floor(vLook.z + 0.5), ${FACADE_STYLE_STEP}.0);
    trait = style == STYLE_PANEL ? ${SURFACE_TRAIT.panel} : style == STYLE_PLASTER || style == STYLE_COTTAGE
      ? ${SURFACE_TRAIT.plaster} : ${SURFACE_TRAIT.brick};
    if (style == STYLE_COTTAGE) coat = houseCoat(seed, metres);
  }
#ifndef CUT
  else if (kind == ${LOOK_KIND.kit}) {
    cell = kitSlot(vUv);
    if (!kitWindow(cell) && !kitDoor(cell)) {
      picture = !kitCoat(cell, metres, seed, coat);
      trait = picture ? ${SURFACE_TRAIT.plain} : ${SURFACE_TRAIT.plaster};
    }
  }
#else
  else if (kind == ${LOOK_KIND.fence}) picture = !fenceCoat(vUv, metres, seed, coat, trait);
#endif

  Wall w = wallOf(N, vPlace, vPlace + uEye.xyz, vUv, distance);
  Surface s = Surface(vec3(0.0), vLook.x, N, vMore.x, vec3(0.04));
  vec4 scan = texture(uColours, vec3(coat.uv, coat.layer));
  vec4 slope = vec4(dFdx(coat.uv), dFdy(coat.uv));
  vec4 uvSlope = vec4(dFdx(vUv), dFdy(vUv));
#ifdef TOWN_STONE
  vec3 stepX = dFdx(vPlace), stepY = dFdy(vPlace);
#endif
  float alpha = 1.0;
  if (picture) {
    vec4 t = textureGrad(uPictures, vec3(vUv, vTint.a), uvSlope.xy, uvSlope.zw);
    s.albedo = t.rgb * vTint.rgb;
    alpha = t.a;
  } else {
    s.albedo = scan.rgb * coat.tint;
    cavity = scan.a;
    if (kind != ${LOOK_KIND.metal} && kind != ${LOOK_KIND.glass})
      wallRelief(s, w, coat.uv, slope, coat.layer, kind == ${LOOK_KIND.facade} ? 1.0 : vLook.z);
  }
#ifdef CUT
  bool net = kind == ${LOOK_KIND.net};
  if (net) alpha = netShare(vUv, abs(uvSlope.xy) + abs(uvSlope.zw) + 1e-5);
  // Holes: a clean edge near by; far away the share of threads becomes a share of the samples.
  float edge = max(fwidth(alpha), 1e-3);
  float texels = max(length(uvSlope.xy), length(uvSlope.zw)) * 1024.0;
  if (!net) alpha = mix(clamp((alpha - 0.45) / edge + 0.5, 0.0, 1.0), min(alpha * 1.25, 1.0), smoothstep(1.0, 3.0, texels));
  if (alpha < (uSoftEdges > 0.5 ? 0.12 : 0.45)) discard;
  if (kind == ${LOOK_KIND.fence}) drawGate(s, w, vUv, uvSlope);
#endif

  // The glass is lit at once: afterwards only its colour has to be remembered.
  vec3 glass = vec3(0.0);
  float glassy = 0.0;
  if (upright) {
    // The street takes light from the lowest metres.
    s.shade *= mix(0.62, 1.0, smoothstep(0.0, 3.0, vMore.y));
    if (trait >= ${SURFACE_TRAIT.brick} && trait <= ${SURFACE_TRAIT.plaster})
      wallWear(s, w, trait, vMore.y, seed);
    if (kind == ${LOOK_KIND.facade} || kind == ${LOOK_KIND.kit} || kind == ${LOOK_KIND.house} || kind == ${LOOK_KIND.glass}) {
      float sunny = 1.0;
      Pane pane = drawOpenings(kind, cell, w, s, seed, sunny);
      // The shadow of a reveal on its frame: a second look at the shadow map would cost more than
      // these few pixels are worth.
      s.albedo *= mix(0.4, 1.0, sunny);
      glassy = pane.glass;
      if (glassy > 0.005) glass = paneLight(pane, w, vPlace, site) + vGlow;
    }
  } else if (trait >= ${SURFACE_TRAIT.slate} && trait <= ${SURFACE_TRAIT.felt})
    roofWear(s, w, vPlace + uEye.xyz, metres, trait, seed);
#if !defined(CUT) || defined(LOOSE)
  // Outside of the walls above: a pole that was knocked down keeps it.
  if (limed) limeWash(s, w, vUv, length(uvSlope.yw), seed);
#endif
#ifdef TOWN_STONE
  if (trait == ${SURFACE_TRAIT.masonry}) {
    if (upright) {
      masonryPatches(s, w, coat, slope, vPlace + uEye.xyz);
      masonryAfar(s, w, coat, vPlace + uEye.xyz);
    }
  } else if (trait == ${SURFACE_TRAIT.rock}) cliffScan(s, w, coat, vPlace + uEye.xyz, stepX, stepY);
#endif
#ifndef CUT
  if (trait == ${SURFACE_TRAIT.masonry}) masonryWear(s, w, vPlace + uEye.xyz, vMore.y, upright);
  else if (trait == ${SURFACE_TRAIT.rock}) rockFace(s, w, vPlace + uEye.xyz);
#endif
  s.shade *= cavity;

#if defined(SHOW_COLOUR) || defined(SHOW_LAYER) || defined(SHOW_AMBIENT) || defined(SHOW_NORMAL) || defined(SHOW_OPEN) || defined(SHOW_SHADE) || defined(SHOW_SUN)
  colour = finish(s, site, vGlow);
#else
  // Roofs and ledges hold snow; needles and leaves only a little.
  snowOver(s.albedo, s.rough, s.normal, vPlace + uEye.xyz, 0.9);
  vec3 light = vec3(0.0);
  if (kind == ${LOOK_KIND.metal}) {
    s.f0 = vTint.rgb * 0.6; // the tint is worked out over a grey scan of 0.6
    s.albedo = s.f0 * 0.05;
    light = metalLight(s, w, vPlace, site);
  } else if (kind == ${LOOK_KIND.glass} && !upright) {
    // Skylights and round panes: a dark mirror.
    vec3 R = reflect(vPlace / distance, s.normal);
    float share = 0.08 + 0.92 * pow(1.0 - max(-dot(vPlace / distance, s.normal), 0.0), 5.0);
    light = mix(vec3(0.02), skyMirror(R, 0.05), share);
  }
#ifdef CUT
  else if (trait == ${SURFACE_TRAIT.leaf})
    light = litLeaf(s.albedo, vPlace, s.normal, vAmbient, site, s.shade, 0.45);
#endif
  else {
    if (glassy < 0.995)
      light = litSurface(s.albedo, s.rough, s.f0, vPlace, s.normal, vAmbient, site, s.shade) + vGlow;
#ifdef HOME_INTERIOR
    light += frameSpill;
#endif
    light = mix(light, glass, glassy);
#ifndef CUT
    // Backlit vinyl, on the same circuit as the light under the awning.
    if (trait == ${SURFACE_TRAIT.shop}) light += s.albedo * (0.045 + 0.62 * uSun.w);
#endif
  }
  // Air and tone curve once, whatever it was.
  colour = vec4(display(throughAir(light, vPlace)), 1.0);
#endif
#ifdef CUT
  colour.a = alpha;
#endif
}`;
