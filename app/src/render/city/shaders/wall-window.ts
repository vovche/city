// An opening cuts through the wall to a recessed frame. Nearby glazing reflects
// the same street as car paint. Furnishings use the town's shared picture array.

import { HOME_ROOM } from './home-room';
import { SHOP_ROOM } from './shop-room';
import { DISPLAY_ROW, SHOP_COLUMN, SIGN_COUNT } from '../shop-sheet';

export const WALL_WINDOW = `
/** Rooms: what stands behind the glass. */
const float ROOM_HOME = 0.0;
const float ROOM_STAIR = 1.0;
const float ROOM_SHOP = 2.0;
const float ROOM_HALL = 3.0;
struct Opening {
  vec2 at;      // metres from its left lower corner
  vec2 size;    // m
  float id;     // 0..1, its own number
  float depth;  // of the frame behind the face of the wall, m
  float border; // width of the frame, m
  vec2 panes;   // sashes side by side, height of the crossbar 0..1 (0 = none)
  vec3 paint;   // of the frame
  float room;
  float share;  // 1 near, 0 where the window has become a part of the mean colour of the wall
};
/** What an opening leaves to the light: how much of the pixel is glass and where it looks in. */
struct Pane { float glass; vec2 at; vec2 size; float id; float room; float sunny; float edge; float tilt; float far; };

vec3 curtainDye(float id) {
  float dye = pick(id, 10.0);
  return dye < 0.3 ? vec3(0.5, 0.28, 0.16) : dye < 0.55 ? vec3(0.62, 0.55, 0.4)
    : dye < 0.8 ? vec3(0.2, 0.3, 0.36) : vec3(0.42, 0.14, 0.13);
}

${SHOP_ROOM}
${HOME_ROOM}

const Pane NO_PANE = Pane(0.0, vec2(0.0), vec2(1.0), 0.0, 0.0, 1.0, 1.0, 0.0, 0.0);

/** Paints reveal and frame into the surface; the glass is left to paneLight(). */
Pane cutOpening(Opening o, Wall w, inout Surface s, inout float sunny, vec3 jamb) {
  Pane pane = NO_PANE;
  float hole = within(o.at, o.size, w.px) * o.share;
  if (hole <= 0.0) return pane;
#ifdef LEAN
  vec2 q = o.at;
  float seen = 1.0;
#else
  vec2 q = o.at + w.ray.xy / w.ray.z * o.depth;
  float seen = within(q, o.size, w.px);
  // The sun over the edge of the hole.
  vec3 sun = vec3(dot(uSun.xyz, w.T), uSun.y, dot(uSun.xyz, w.N));
  if (sun.z > 0.02) {
    vec2 lit = q + sun.xy / sun.z * o.depth;
    sunny = mix(sunny, mix(0.35, within(lit, o.size, w.px + 0.015), seen), hole);
  }
#endif
  vec2 inner = o.size - 2.0 * o.border;
  vec2 g = q - o.border;
  float glass = within(g, inner, w.px);
  float column = g.x / inner.x * o.panes.x;
  float middle = min(fract(column), 1.0 - fract(column)) * inner.x / o.panes.x;
  float bar = column > 0.5 && column < o.panes.x - 0.5 ? line(middle, 0.07, w.px.x) : 0.0;
  if (o.panes.y > 0.0) {
    float rail=g.y-inner.y*o.panes.y;
    if (o.size.x < 1.0 && o.panes.x > 1.0) bar *= clamp(0.5-rail/w.px.y,0.0,1.0);
    bar=max(bar,line(rail,0.055,w.px.y));
  }
  glass *= (1.0 - bar) * seen;

  // The frame: edges a little darker, where the sash meets the wall and the glass.
  float rim = min(min(q.x, o.size.x - q.x), min(q.y, o.size.y - q.y));
  float ease = 0.72 + 0.28 * smoothstep(0.0, 0.03 + w.px.x, rim);
  vec3 paint = mix(jamb, o.paint, seen);
  s.albedo = mix(s.albedo, paint, hole);
  smoothOver(s, w, hole);
  s.rough = mix(s.rough, 0.45, hole * seen);
  s.shade *= mix(1.0, mix(q.y < 0.0 ? 0.9 : 0.55, ease, seen), hole);
#ifndef LEAN
  if (seen < 0.5) {
    vec3 side = q.y < 0.0 ? vec3(0.0, 1.0, 0.0) : q.y > o.size.y ? vec3(0.0, -1.0, 0.0)
      : q.x < 0.0 ? w.T : -w.T;
    s.normal = normalize(mix(s.normal, side, hole * 0.9));
  }
#endif
  pane.glass = glass * hole;
  pane.at = g;
  pane.size = inner;
  pane.id = o.id;
  pane.room = o.room;
  pane.sunny = sunny;
  vec2 sash = vec2(middle, o.panes.y > 0.0 ? abs(g.y - inner.y * o.panes.y) : 1.0);
  pane.edge = min(min(min(g.x, inner.x - g.x), min(g.y, inner.y - g.y)), min(sash.x, sash.y));
#ifdef HOME_INTERIOR
  if (o.room == ROOM_HOME && w.distance<28.0 && o.border>0.0)
    pane.edge = glazingBar(o, w, g, inner, column, middle, seen, hole, s);
#endif
  pane.tilt = pick(o.id, 3.0 + floor(column));
  return pane;
}

/** Windows too small to be drawn one by one: their share of the wall is glass, first with the
 *  lamp of every flat, in the end with the mean of all. */
void meltWindows(inout Pane pane, Opening o, Wall w, float share) {
  if (share <= 0.0) return;
  pane.glass = max(pane.glass, share * 0.75);
  pane.at = o.size * 0.5;
  pane.size = o.size;
  pane.id = o.id;
  pane.room = o.room;
  pane.edge = 1.0;
  pane.far = smoothstep(0.3, 1.0, w.px.x / 3.2);
}

/** The window of a pane with coordinates of its own (wall-coordinates.ts, model kit): u = its
 *  number + 0..1 across it, v = 0 at its top. frame: width of the frame to draw, 0 = it has one. */
Opening paneOpening(Wall w, vec2 uv, float frame, float seed) {
  vec2 size = clamp(abs(w.perUv), vec2(0.1), vec2(12.0));
  vec2 at = fract(uv);
  if (w.perUv.x < 0.0) at.x = 1.0 - at.x;
  Opening o = Opening(vec2(at.x, 1.0 - at.y) * size, size, hash21(floor(uv) + seed * 251.0), 0.05,
    frame, vec2(size.x > 1.25 ? 2.0 : 1.0, size.y > 1.7 ? 0.7 : 0.0), vec3(0.7),
    size.x > 2.4 ? ROOM_SHOP : ROOM_HOME, 1.0);
  if (frame > 0.0 && uv.y < 0.0 && uv.x >= ${SHOP_COLUMN}.0 && uv.x < ${SHOP_COLUMN + 2 * SIGN_COUNT}.0) {
    float index = floor(uv.x) - ${SHOP_COLUMN}.0;
    bool door = uv.y < ${DISPLAY_ROW}.0;
    o.room = ROOM_SHOP;
    o.id = hash21(vec2(floor(index * 0.5), 1.0));
    o.panes = vec2(1.0, door ? 0.805 : 0.77);
    o.paint = mix(vec3(0.27,0.3,0.32), vec3(0.79,0.78,0.71), step(0.3, o.id));
    o.depth = 0.035;
  }
  if (frame <= 0.0) { o.depth = 0.0; o.panes = vec2(1.0, 0.0); }
  return o;
}

/** Share of the rooms with a light on: late in the evening every second one, by day a few. */
float awakeShare(float room) {
  float night = uSun.w;
  return room == ROOM_STAIR ? 0.92 * smoothstep(0.1, 0.3, night)
    : room == ROOM_SHOP ? mix(0.8, 0.7, night)
    : room == ROOM_HALL ? mix(0.1, 0.25, night) : mix(0.04, 0.48, smoothstep(0.0, 0.8, night));
}
/** Colour and strength of the lamp behind a window, 0 when nobody is at home. */
vec3 lampBehind(float id, float room) {
  float night = uSun.w;
  if (pick(id, 1.0) > awakeShare(room)) return vec3(0.0);
  float kind = pick(id, 2.0);
  vec3 lamp = kind < 0.45 ? vec3(1.0, 0.62, 0.29) : kind < 0.75 ? vec3(1.0, 0.72, 0.42)
    : kind < 0.93 ? vec3(1.0, 0.86, 0.66) : vec3(0.35, 0.55, 1.0);
  if (room != ROOM_HOME) lamp = room == ROOM_STAIR ? vec3(0.95, 0.84, 0.6) * 0.6
    : vec3(1.0, 0.92, 0.78);
  return lamp * (0.55 + 0.75 * pick(id, 4.0)) * mix(0.35, 1.0, smoothstep(0.0, 0.6, night));
}

/** The room behind a pane without its light: walls, floor, a picture, a wardrobe. */
vec3 roomSeen(Pane p, Wall w, out vec3 place, out vec3 box) {
#if !defined(LEAN) && !defined(CUT)
  if (p.room == ROOM_SHOP && vLook.w >= FIRST_ROOM_LAYER && vUv.y < 0.0)
    return shopRoom(p, w, place, box);
#endif
  float side = p.room == ROOM_HOME ? 0.7 : 1.6;
  float sill = p.room == ROOM_HOME ? 0.85 : 0.5;
  box = vec3(p.size.x + 2.0 * side, max(2.7, p.size.y + sill + 0.3), p.room == ROOM_HOME ? 3.8 : 6.0);
  vec3 from = vec3(p.at.x + side, p.at.y + sill, 0.0);
  vec3 ray = vec3(w.ray.xy, max(w.ray.z, 0.05));
  vec3 wall = (mix(vec3(0.0), box, step(0.0, ray)) - from) / (ray + vec3(equal(ray, vec3(0.0))) * 1e-4);
  float reach = min(min(wall.x, wall.y), wall.z);
  place = from + ray * reach;
  float tone = pick(p.id, 5.0);
  vec3 paper = tone < 0.3 ? vec3(0.62, 0.54, 0.4) : tone < 0.55 ? vec3(0.5, 0.56, 0.48)
    : tone < 0.8 ? vec3(0.66, 0.6, 0.55) : vec3(0.46, 0.52, 0.6);
  if (reach == wall.y) return ray.y > 0.0 ? vec3(0.72) : vec3(0.26, 0.16, 0.09);
  bool across = reach == wall.x;
#ifdef HOME_INTERIOR
  if (p.room == ROOM_HOME) return homeWall(p, w, place, box, reach, across, paper);
#endif
  if (across && p.room != ROOM_SHOP) return paper * 0.9;
  vec2 q = vec2(across ? place.z / box.z + 0.37 : place.x / box.x, place.y / box.y);
  float shelf = pick(p.id, 6.0);
  if (p.room == ROOM_SHOP) {
    // Shelves full of goods.
    float row = fract(q.y * 6.0);
    if (q.y > 0.84) return paper;
    float goods = pick(floor(q.x * 46.0) + floor(q.y * 6.0) * 7.0, 8.0);
    // Whole stretches of a shelf hold the same thing.
    float brand = pick(floor(q.x * 6.0) + floor(q.y * 6.0) * 5.0, 9.0);
    vec3 pack = mix(vec3(0.42, 0.38, 0.32), vec3(brand, pick(brand, 1.0), pick(brand, 2.0)), 0.45);
    return row < 0.12 ? vec3(0.5) : mix(vec3(0.2, 0.19, 0.17), pack * (0.7 + 0.5 * goods),
      step(row, 0.45 + 0.4 * goods));
  }
  float left = 0.1 + 0.5 * shelf;
  if (q.x > left && q.x < left + 0.3 && q.y < 0.74) return vec3(0.24, 0.14, 0.075);
  float art = 0.75 - 0.6 * shelf;
  if (abs(q.x - art) < 0.09 && abs(q.y - 0.6) < 0.09) return vec3(0.5, 0.4, 0.22) * (0.5 + tone);
  return paper;
}

/** Light that comes out of a window or back from its glass. */
vec3 paneLight(Pane p, Wall w, vec3 v, Site site) {
  float night = uSun.w;
  vec3 lamp = lampBehind(p.id, p.room);
  if (p.far > 0.0) lamp = mix(lamp, vec3(0.93, 0.7, 0.45) * awakeShare(p.room) * mix(0.35, 0.9, night), p.far);
  vec3 day = (vAmbient * site.open + uBounce.rgb) * 0.5;
  vec3 sun = uSunLight.rgb * max(dot(w.N, uSun.xyz), 0.0) * p.sunny
    * (1.0 - smoothstep(-0.2, 2.0, site.shadowTop - site.height));
  vec3 light;
  // Curtains, blinds and flowers hang right behind the glass.
  float kind = p.room == ROOM_HOME ? pick(p.id, 7.0) : 1.0;
  float width = pick(p.id, 9.0);
  vec2 q = p.at / p.size;
  float cloth = 0.0;
  vec3 weave = vec3(0.0);
#ifdef LEAN
  light = vec3(0.3, 0.27, 0.23) * (day * 0.45 + lamp * 0.6);
#else
  if (w.distance < 60.0) {
    vec3 place, box;
    vec3 room = roomSeen(p, w, place, box);
    vec3 bulb = vec3(box.x * 0.5, box.y - 0.5, box.z * 0.5) - place;
    light = room * (day * mix(1.1, 0.22, place.z / box.z)
      + lamp * (0.35 + 1.5 / (0.8 + dot(bulb, bulb))));
  } else light = vec3(0.4, 0.36, 0.3) * (day * 0.55 + lamp);
#endif
  float fold = 0.82 + 0.18 * sin(q.x * p.size.x * 42.0 + width * 9.0) * step(w.px.x, 0.04);
  if (kind < 0.36) {
    // Tulle over the whole window.
    cloth = 0.62;
    weave = vec3(0.78, 0.77, 0.74) * fold;
  } else if (kind < 0.7) {
    float open = 0.5 - 0.17 - 0.16 * width;
    cloth = 0.95 * smoothstep(-0.02, 0.02, abs(q.x - 0.5) - open);
    weave = curtainDye(p.id) * fold;
  } else if (kind < 0.8) {
    cloth = 0.9 * step(0.35 + 0.5 * width, q.y);
    weave = vec3(0.68, 0.64, 0.56);
  }
#ifdef HOME_INTERIOR
  if (kind < 0.8 && w.distance < 50.0) homeCurtain(p, w, kind, width, cloth, weave);
#endif
  vec3 behind = weave * (day * 1.1 + sun * 0.5 + lamp * (kind < 0.36 ? 0.75 : 0.45));
  if (p.far > 0.0) {
    behind = mix(behind, vec3(0.5) * (day * 1.1 + sun * 0.5 + lamp * 0.5), p.far);
    cloth = mix(cloth, 0.5, p.far);
  }
  light = mix(light + sun * 0.02, behind, cloth);
#ifdef HOME_INTERIOR
  if (p.room == ROOM_HOME && w.distance < 32.0) homeSill(p, w, width, sun, day, lamp, light);
#endif

  // The street in the glass. No pane hangs quite straight, and old glass is a little wavy.
  vec2 lean = 0.022 * (vec2(p.tilt, pick(p.tilt, 1.0)) - 0.5) + 0.004 * sin(p.at * 5.0 + p.tilt * 20.0);
  vec3 n = normalize(w.N + w.T * lean.x + vec3(0.0, lean.y, 0.0));
  vec3 to = v / w.distance;
  vec3 R = reflect(to, n);
  float facing = max(-dot(to, n), 0.0);
  // Two sheets of glass send back twice what one does.
  float back = 1.0 - facing;
  float back2 = back * back;
  float share = 0.1 + 0.9 * back2 * back2 * back;
  float roofs = 0.05 + 0.16 * noise(R.xz * 7.0 + w.at.x * 0.02);
  vec3 street = uBounce.rgb * 0.75;
  vec3 mirrored = mix(street, skyMirror(R, 0.0), smoothstep(roofs - 0.03, roofs + 0.05, R.y));
#if !defined(CUT) && !defined(LEAN)
  // Windows face the opposite side of the street, farther than the first
  // reflections on bodywork. Let them fade into the horizon with distance.
  if (uStreetAt.w>0.5 && w.distance<32.0) {
    vec3 P = v + uEye.xyz;
    float near = 1.0 - smoothstep(12.0,32.0,max(w.distance,length(P-uStreetAt.xyz)));
    if (near>0.0) mirrored=mix(mirrored,streetMirror(R*2.0,P,mirrored,0.085),near);
  }
  // The glass sits behind the rebate. Old panes pick up a green cast along their edges.
  float seal = (1.0-smoothstep(0.0,0.035+w.px.x,p.edge)) * (1.0-smoothstep(0.04,0.14,w.px.x));
  light *= (1.0-0.45*seal) * mix(vec3(1.0),vec3(0.78,0.93,0.9),p.tilt);
  mirrored *= vec3(0.91,0.96,1.0) * (1.0-0.3*seal);
#endif
  float glint = pow(max(dot(R, uSun.xyz), 0.0), 900.0) * 6.0;
  mirrored += uSunLight.rgb * glint * (1.0 - smoothstep(-0.2, 2.0, site.shadowTop - site.height));
  light = light * (1.0 - share) * 0.9 + mirrored * share;
  // Dust gathers along the frame.
  float dirt = 0.16 * (1.0 - smoothstep(0.0, 0.09, p.edge)) + 0.02;
  return mix(light, vec3(0.3, 0.27, 0.22) * (day * 1.6 + sun * 0.6), dirt);
}
`;
