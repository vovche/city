/** Detail zones of the authored city atlases, from the exporters in map/generator
 * (house_textures, build_kit_atlas, build_house_facades, build_brick_textures). The zone only
 * says which grain may modulate a texel; colour, alpha and painting stay the exporter's. */
export type AtlasFamily = 'fence' | 'kit' | 'house' | 'wall';

export const DETAIL_ZONE = { none: 0, mineral: 1, wood: 2, paint: 3 } as const;
type Zone = (typeof DETAIL_ZONE)[keyof typeof DETAIL_ZONE];
const { none: N, mineral: M, wood: W, paint: P } = DETAIL_ZONE;

export function cityAtlas(name: string): AtlasFamily | undefined {
  if (name === 'fence_tex') return 'fence';
  if (name === 'kit_atlas') return 'kit';
  if (name === 'house_facade_tex') return 'house';
  if (/^(brick_(red|white)|panel_gray)_tex(_[bc])?$/.test(name)) return 'wall';
}

/** house_textures.FENCE_STRIP_ORDER, top down. Chain link is a sub-pixel cut-out: left alone. */
const FENCE: readonly Zone[] = [W, W, W, W, P, P, N, M, M];

/** kits.json atlas slots, 8 x 8. Windows (19-24, 60, 61), mesh, trees, cars and the unused
 * cells stay N. */
const KIT: readonly Zone[] = Array.from({ length: 64 }, (_, slot) => {
  if ([14, 25, 26, 27, 34, 39].includes(slot)) return W;
  if ([28, 33, 35, 40, 47, 49, 50, 51, 52].includes(slot)) return P;
  if (slot <= 18 || [29, 30, 31, 32, 37, 38, 56, 57, 58, 59].includes(slot)) return M;
  return N;
});
/** Glazed leaf of door.glazed (cell 27), in cell fractions with a texel of margin. */
const KIT_GLAZING = [31 / 256, 25 / 256, 226 / 256, 106 / 256] as const;

/** x0, y0, x1, y1 in wall metres, y up from the wall foot. */
type Box = readonly [number, number, number, number];
interface Wall {
  keep: Box[];
  wood: Box[];
}
const HOUSE = { width: 1024, height: 512, px: 32, gutter: 4, wallH: 3.85, row: 127 };
const WALL_X = [4, 328, 652] as const;
const WALL_M = [10, 10, 8] as const;
const HEAD = 2.99;

/** build_house_facades.draw_wall: what must keep its painted pixels, per type and wall. */
function houseWall(type: number, wall: number): Wall {
  const big = type === 3,
    shutter = type === 2,
    gas = type !== 2;
  const keep: Box[] = [];
  const window = (x: number, w: number, h: number) => {
    const side = shutter ? 0.45 : 0.17;
    keep.push([x - side, HEAD - h - 0.14, x + w + side, HEAD + 0.13]);
  };
  if (wall === 0) {
    if (big) {
      window(5.55, 1.1, 1.5);
      window(7.3, 1.5, 1.5);
    } else {
      window(5.55, 1.1, 1.2);
      window(7.45, 1.1, 1.2);
    }
    // Door lintel and frame around the leaf, then its yellow handle.
    keep.push([2.74, 0.85, 2.9, 3.08], [3.7, 0.85, 3.87, 3.08], [2.74, 2.9, 3.87, 3.08]);
    keep.push([3.53, 1.87, 3.64, 2.09]);
    if (gas) keep.push([0.5, 3.19, 9.5, 3.32], [1.57, 1.9, 1.69, 3.25], [1.41, 1.52, 1.85, 1.96]);
  } else
    for (const c of wall === 1 ? [2.8, 7.2] : [2.4, 5.6])
      window(c - (big ? 0.75 : 0.55), big ? 1.5 : 1.1, big ? 1.5 : 1.2);
  return { keep, wood: wall === 0 ? [[2.9, 0.85, 3.7, 2.91]] : [] };
}
const WALLS = [0, 1, 2, 3].flatMap(type => [0, 1, 2].map(wall => houseWall(type, wall)));

const inside = (x: number, y: number, [x0, y0, x1, y1]: Box) =>
  x >= x0 && x <= x1 && y >= y0 && y <= y1;

/** CPU statement of the shader's zone lookup. u, v are glTF UVs (v down the image). */
export function atlasZone(family: AtlasFamily, u: number, v: number): Zone {
  if (family === 'wall') return M;
  if (family === 'fence') return FENCE[Math.min(8, Math.max(0, Math.floor(v * 9)))]!;
  if (family === 'kit') {
    const slot = Math.floor(v * 8) * 8 + Math.floor(u * 8);
    if (slot === 27 && inside((u * 8) % 1, (v * 8) % 1, KIT_GLAZING)) return N;
    return KIT[slot] ?? N;
  }
  const px = u * HOUSE.width,
    py = v * HOUSE.height - HOUSE.gutter;
  const type = Math.floor(py / HOUSE.row);
  const wall = px >= WALL_X[2] ? 2 : px >= WALL_X[1] ? 1 : 0;
  const x = (px - WALL_X[wall]!) / HOUSE.px;
  const y = HOUSE.wallH - (py - type * HOUSE.row) / HOUSE.px;
  if (type < 0 || type > 3 || x < 0 || x > WALL_M[wall]! || y < 0) return N;
  const zones = WALLS[type * 3 + wall]!;
  if (zones.keep.some(b => inside(x, y, b))) return N;
  return zones.wood.some(b => inside(x, y, b)) ? W : M;
}

const f = (n: number) => n.toFixed(4);
const box = (b: Box) => `bellAtlasBox(p,vec4(${b.map(f).join(',')}))`;

/** GLSL of atlasZone, generated from the same tables. */
export function atlasZoneGlsl(): string {
  const table = (name: string, at: string, zones: readonly Zone[]) =>
    zones
      .map((z, i) => (z ? `  if (${at} == ${i}) ${name} = ${f(z)};` : ''))
      .filter(Boolean)
      .join('\n');
  const walls = WALLS.map((w, i) => {
    const keep = w.keep.map(box).join(' || ');
    const wooden = w.wood.map(b => `  if (${box(b)}) zone = ${f(W)};\n`).join('');
    return ` if (id == ${i}) {\n  zone = ${f(M)};\n${wooden}  if (${keep}) zone = 0.0;\n }`;
  }).join('\n');
  return `
bool bellAtlasBox(vec2 p, vec4 b) { return all(greaterThanEqual(p,b.xy)) && all(lessThanEqual(p,b.zw)); }
float bellAtlasZone(vec2 uv) {
  float zone = 0.0;
#ifdef BELL_ATLAS_WALL
  zone = ${f(M)};
#endif
#ifdef BELL_ATLAS_FENCE
  int strip = int(clamp(floor(uv.y*9.0),0.0,8.0));
${table('zone', 'strip', FENCE)}
#endif
#ifdef BELL_ATLAS_KIT
  vec2 c = floor(uv*8.0);
  int slot = int(c.y*8.0+c.x);
${table('zone', 'slot', KIT)}
  if (slot == 27 && bellAtlasBox(fract(uv*8.0),vec4(${KIT_GLAZING.map(f).join(',')}))) zone = 0.0;
#endif
#ifdef BELL_ATLAS_HOUSE
  float px = uv.x*${f(HOUSE.width)};
  float py = uv.y*${f(HOUSE.height)}-${f(HOUSE.gutter)};
  int type = int(floor(py/${f(HOUSE.row)}));
  int wall = px >= ${f(WALL_X[2])} ? 2 : px >= ${f(WALL_X[1])} ? 1 : 0;
  float x0 = wall == 2 ? ${f(WALL_X[2])} : wall == 1 ? ${f(WALL_X[1])} : ${f(WALL_X[0])};
  vec2 p = vec2((px-x0)/${f(HOUSE.px)}, ${f(HOUSE.wallH)}-(py-float(type)*${f(HOUSE.row)})/${f(HOUSE.px)});
  float width = wall == 2 ? ${f(WALL_M[2])} : ${f(WALL_M[0])};
  if (type >= 0 && type <= 3 && p.x >= 0.0 && p.x <= width && p.y >= 0.0) {
  int id = type*3+wall;
${walls}
  }
#endif
  return zone;
}`;
}
