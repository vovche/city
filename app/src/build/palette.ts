// What the editor may put into a session: the generator's palettes (build_data.py EDIT_WALLS,
// EDIT_ROOFS, EDIT_FENCES, EDIT_TREES) with the colours of build_glb.py, for swatches and proxies.
// The generator refuses anything outside these lists, so the editor offers nothing else.

export interface Swatch {
  name: string;
  label: string;
  /** sRGB colour for the HUD and the proxies */
  hex: string;
}

export const WALLS: readonly Swatch[] = [
  { name: 'house_brick_red', label: 'Червона цегла', hex: '#752e1a' },
  { name: 'house_brick_white', label: 'Біла цегла', hex: '#d1ccb8' },
  { name: 'school_blue', label: 'Блакитний', hex: '#94b8cc' },
  { name: 'school_turquoise', label: 'Бірюзовий', hex: '#3d9e94' },
  { name: 'building_house', label: 'Охра', hex: '#664726' },
  { name: 'building_residential', label: 'Коричневий', hex: '#523b1f' },
  { name: 'building_apartments', label: 'Сірий', hex: '#3d3d3b' },
  { name: 'building_commercial', label: 'Темно-коричневий', hex: '#543829' },
  { name: 'building_industrial', label: 'Промисловий', hex: '#33302b' },
];

export const ROOFS: readonly Swatch[] = [
  { name: 'roof_slate', label: 'Шифер', hex: '#26292b' },
  { name: 'roof_slate_dark', label: 'Темний шифер', hex: '#1a1c1f' },
  { name: 'roof_red', label: 'Червоний', hex: '#42120b' },
  { name: 'roof_brown', label: 'Коричневий', hex: '#2b170d' },
  { name: 'roof_gray', label: 'Сірий', hex: '#212121' },
  { name: 'roof_green', label: 'Зелений', hex: '#122112' },
  { name: 'roof_metal', label: 'Метал', hex: '#4d5457' },
  { name: 'roof_flat', label: 'Плоский (бітум)', hex: '#17171a' },
];

export interface FenceType extends Swatch {
  /** default height, metres; the generator's default for the type */
  height: number;
}

export const FENCES: readonly FenceType[] = [
  { name: 'fence_wood', label: 'Деревʼяний', hex: '#7a572e', height: 1.3 },
  { name: 'fence_metal', label: 'Металевий', hex: '#6b7880', height: 1.9 },
  { name: 'fence_mesh', label: 'Сітка', hex: '#333b3b', height: 1.5 },
  { name: 'fence_brick', label: 'Цегляний', hex: '#703321', height: 1.3 },
  { name: 'fence_concrete', label: 'Бетонний', hex: '#ada899', height: 1.8 },
  { name: 'fence_blue', label: 'Синій (профлист)', hex: '#1a4d9e', height: 1.8 },
  { name: 'fence_green', label: 'Зелений штахетник', hex: '#2f6b55', height: 1.5 },
  { name: 'fence_sheet', label: 'Зелений профлист', hex: '#234d3a', height: 1.9 },
];

export interface TreeKind extends Swatch {
  /** canopy radius of the proxy, metres */
  radius: number;
}

export const TREES: readonly TreeKind[] = [
  { name: 'spruce', label: 'Ялина', hex: '#0b2109', radius: 2.0 },
  { name: 'oak', label: 'Дуб', hex: '#12301a', radius: 2.4 },
  { name: 'poplar', label: 'Тополя', hex: '#17380f', radius: 1.2 },
  { name: 'birch', label: 'Береза', hex: '#244712', radius: 1.9 },
  { name: 'linden', label: 'Липа', hex: '#1c3d0d', radius: 1.7 },
];

function index(list: readonly Swatch[]): ReadonlyMap<string, Swatch> {
  return new Map(list.map(s => [s.name, s] as const));
}

const BY_NAME = {
  wall: index(WALLS),
  roof: index(ROOFS),
  fence: index(FENCES),
  tree: index(TREES),
};

export function wallSwatch(name: string = ''): Swatch | undefined {
  return BY_NAME.wall.get(name);
}
export function roofSwatch(name: string = ''): Swatch | undefined {
  return BY_NAME.roof.get(name);
}
export function fenceSwatch(name: string): FenceType | undefined {
  return BY_NAME.fence.get(name) as FenceType | undefined;
}
export function treeSwatch(name: string): TreeKind | undefined {
  return BY_NAME.tree.get(name) as TreeKind | undefined;
}
