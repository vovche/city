// The two painted sheets of old map packages, drawn anew: a cell of the sheet says what stands
// there, the shader draws it from scans and arithmetic, sharp at two metres.

import { SURFACE_TRAIT } from '../look-kinds';

/** Cells of the kit sheet (8 x 8) by what they are; map/generator/build_kit_atlas.py. */
const KIT = {
  red: [11],
  darkRed: [59],
  silicate: [12, 18],
  planks: [14],
  panels: [16, 56],
  plaster: [0, 1, 2, 3, 4, 5, 13, 15, 17, 57, 58],
} as const;
/** Sashes side by side and height of the crossbar of the kit windows. */
const KIT_WINDOWS: Readonly<Record<number, readonly [number, number]>> = {
  19: [2, 0.72],
  20: [2, 0.7],
  21: [3, 0.7],
  22: [2, 0],
  23: [2, 0],
  24: [1, 0.7],
  60: [2, 0.6],
  61: [2, 0.66],
};
const DOORS = [25, 26, 27, 28];

const anyOf = (slots: readonly number[]): string =>
  slots.map(slot => `slot == ${slot}`).join(' || ');
const windows = Object.entries(KIT_WINDOWS)
  .map(([slot, [across, bar]]) => `slot == ${slot} ? vec2(${across.toFixed(1)}, ${bar.toFixed(2)})`)
  .join(' : ');

/** Facade sheet of private houses, 1024 x 512: map/generator/build_house_facades.py. */
const HOUSE_SHEET = { pixelsPerMetre: 32, gutter: 4, rowPixels: 127, heightM: 3.85 };

export const WALL_ATLAS = `
int kitSlot(vec2 uv) {
  vec2 cell = min(floor(uv * 8.0), 7.0);
  return int(cell.y) * 8 + int(cell.x);
}
bool kitWindow(int slot) { return ${anyOf(Object.keys(KIT_WINDOWS).map(Number))}; }
bool kitDoor(int slot) { return ${anyOf(DOORS)}; }
/** A window or a door of the kit sheet: a cell each. */
Opening kitOpening(int slot, Wall w, vec2 uv, float seed) {
  vec2 inner = (fract(uv * 8.0) - 0.0332) / 0.9336;
  vec2 m = w.perUv * 0.9336 / 8.0;
  vec2 size = clamp(abs(m), vec2(0.3), vec2(12.0));
  Opening o = Opening(vec2(m.x > 0.0 ? inner.x : 1.0 - inner.x, m.y > 0.0 ? inner.y : 1.0 - inner.y) * size,
    size, fract(seed * 7.77 + 0.13), 0.1, 0.06, vec2(1.0, 0.0), vec3(0.74), ROOM_HOME, 1.0);
  o.panes = ${windows} : vec2(1.0, 0.0);
  if (size.x > 1.9 && o.panes.x < 3.0) o.panes.x = 3.0;
  if (slot == 19) {
    // Older, narrow frames have a glazed transom above the two lower sashes.
    o.border = 0.045;
    o.depth = 0.075;
  }
  o.room = slot == 23 ? ROOM_SHOP : ROOM_HOME;
  o.paint = slot == 23 ? vec3(0.06) : framePaint(o.id);
  return o;
}
/** The coat of a wall of the kit sheet; false when the picture itself has to serve. */
bool kitCoat(int slot, vec2 metres, float seed, inout Coat wall) {
  if (${anyOf(KIT.red)}) wall = Coat(vec3(1.0), COAT_BRICK.x, metres * COAT_BRICK.y);
  else if (${anyOf(KIT.darkRed)}) wall = Coat(vec3(0.5, 0.42, 0.42), COAT_BRICK.x, metres * COAT_BRICK.y);
  else if (${anyOf(KIT.silicate)}) wall = Coat(vec3(slot == 18 ? 0.75 : 1.0), COAT_SILICATE.x, metres * COAT_SILICATE.y);
  else if (${anyOf(KIT.planks)}) wall = coat(vec3(0.19, 0.28, 0.22), COAT_PLANKS, metres);
  else if (${anyOf(KIT.panels)}) {
    vec3 paint = vec3(0.38, 0.375, 0.35);
    if(slot==56) paint=mix(paint,housePaint(seed),0.69);
    wall=coat(paint, COAT_PANEL, metres);
  }
  else if (${anyOf(KIT.plaster)}) {
    float n = pick(seed, 30.0);
    vec3 paint = slot == 57 ? vec3(0.52, 0.29, 0.09) : slot == 58 ? mix(vec3(0.52,0.5,0.46),housePaint(seed),0.71)
      : n < 0.35 ? vec3(0.62, 0.48, 0.29) : n < 0.55 ? vec3(0.62, 0.57, 0.46)
      : n < 0.7 ? vec3(0.58, 0.36, 0.26) : n < 0.85 ? vec3(0.38, 0.48, 0.38) : vec3(0.44, 0.5, 0.54);
    wall = coat(paint, COAT_PLASTER, metres);
  } else return false;
  return true;
}

// The plinth starts at the base of the exported wall. Its local height comes from
// the atlas gutter so that the courses stay level by a sloping pavement. The second
// test leaves the triangular infill above an eave alone.
void kitPlinth(inout Surface s, Wall w, vec2 uv, float height, float seed) {
  if(height > 1.8 || w.px.y > 0.32) return;
  float y=(0.9668-fract(uv.y*8.0))*abs(w.perUv.y)*0.125;
  float d=y-1.11;
  float under=clamp(0.5-d/w.px.y,0.0,1.0);
  float near=1.0-smoothstep(0.16,0.32,w.px.y);
  vec3 stone=mix(vec3(0.145,0.133,0.108),vec3(0.185,0.2,0.195),seed);
  vec3 base=mix(s.albedo*0.32,stone,0.68);
  s.albedo=mix(s.albedo,base,under*near);
  float lip=line(d,0.075,w.px.y)*near;
  s.albedo=mix(s.albedo,vec3(0.46,0.43,0.37),lip);
  s.shade*=1.0-0.42*line(d+0.065,0.066,w.px.y)*near;
  s.normal=normalize(s.normal+vec3(0.0,0.62*lip,0.0));
}

/** Wall of a private house from its place on the sheet. metres: right from its left end, up from its foot. */
struct House { vec2 at; float length; float type; float side; };
House houseWall(vec2 uv) {
  vec2 p = uv * vec2(1024.0, 512.0) - ${HOUSE_SHEET.gutter}.0;
  House h;
  h.type = clamp(floor(p.y / ${HOUSE_SHEET.rowPixels}.0), 0.0, 3.0);
  h.side = p.x < 322.0 ? 0.0 : p.x < 646.0 ? 1.0 : 2.0;
  h.length = h.side < 1.5 ? 10.0 : 8.0;
  h.at = vec2(p.x - h.side * 324.0, 0.0) / ${HOUSE_SHEET.pixelsPerMetre}.0;
  h.at.y = ${HOUSE_SHEET.heightM} - (p.y - h.type * ${HOUSE_SHEET.rowPixels}.0) / ${HOUSE_SHEET.pixelsPerMetre}.0;
  return h;
}
/** The nearest window of that wall; the street side has a door. */
Opening houseWindow(House h, float seed) {
  vec2 size = vec2(h.type > 2.5 ? 1.5 : 1.1, h.type > 2.5 ? 1.5 : 1.25);
  float a = h.side < 0.5 ? 5.95 : h.side < 1.5 ? 2.8 : 2.4;
  float b = h.side < 0.5 ? 8.05 : h.side < 1.5 ? 7.2 : 5.6;
  if (h.side < 0.5) size.x = 1.1;
  float second = step((a + b) * 0.5, h.at.x);
  float middle = mix(a, b, second);
  float id = hash21(vec2(second + h.side * 2.0 + 3.0, seed * 251.0 + 1.0));
  return Opening(h.at - vec2(middle - size.x * 0.5, 2.99 - size.y), size, id, 0.1, 0.06,
    vec2(2.0, 0.66), framePaint(seed + 0.31), ROOM_HOME, 1.0);
}
/** Plinth, cornice and corners of a private house; up: metres from the floor. */
void paintHouse(inout Surface s, Wall w, vec3 trim, float up, float corner) {
  float foot = clamp(-up / w.px.y + 0.5, 0.0, 1.0);
  float top = clamp((up - 2.58) / w.px.y + 0.5, 0.0, 1.0);
  float tooth = within(vec2(mod(w.at.x, 0.24) - 0.06, up - 2.68), vec2(0.12, 0.13), w.px);
  s.albedo = mix(s.albedo, trim, max(top, corner));
  s.albedo = mix(s.albedo, vec3(0.27, 0.26, 0.24), foot);
  smoothOver(s, w, max(max(top, corner) * 0.6, foot * 0.85));
  s.shade *= 1.0 - 0.45 * tooth - 0.4 * line(up - 2.55, 0.05, w.px.y);
  s.shade *= 1.0 - 0.35 * line(up, 0.05, w.px.y);
}

/** Fence sheet, nine strips from the top: boards in four paints, two of profiled steel, chain
 *  link, brick, concrete. False for chain link, which keeps its picture and its holes. */
bool fenceCoat(vec2 uv, vec2 metres, float seed, inout Coat wall, out int trait) {
  float strip = floor(clamp(uv.y, 0.0, 0.999) * 9.0);
  trait = ${SURFACE_TRAIT.plain};
  if (strip == 6.0) return false;
  float n = pick(seed, 26.0);
  if (strip < 4.0) {
    vec3 paint = strip < 1.0 ? vec3(0.07, 0.21, 0.12) : strip < 2.0 ? vec3(0.07, 0.18, 0.38)
      : strip < 3.0 ? vec3(0.4, 0.28, 0.15) : vec3(0.24, 0.13, 0.07);
    // Every fifth fence has lost its paint to the weather.
    wall = coat(n < 0.2 ? vec3(0.24, 0.215, 0.185) : paint * (0.75 + 0.6 * n), COAT_PLANKS, metres);
  } else if (strip < 6.0)
    wall = coat((strip < 5.0 ? vec3(0.06, 0.2, 0.12) : vec3(0.42, 0.43, 0.44)) * (0.8 + 0.4 * n), COAT_PROFILED, metres);
  else {
    trait = strip < 8.0 ? ${SURFACE_TRAIT.brick} : ${SURFACE_TRAIT.panel};
    if (strip < 8.0) wall = Coat(vec3(1.0), COAT_BRICK.x, metres * COAT_BRICK.y);
    else wall = coat(vec3(0.4, 0.39, 0.36), COAT_PANEL, metres);
  }
  return true;
}
`;
