// The crowns of all trees as a map of heights over the town, and what it means for every tree:
// how much sky and sun its neighbours leave it. Pure, runs in the worker.
import { SHADE_STEP_M, WIDTHS, LOOK_WIDTH, type Plants } from './plants';
import { CROWN_PER_HEIGHT } from './species';

/** Pixels per side; the map covers the same square as the height map of the package. */
export const CROWN_MAP_SIZE = 2048;
/** Metres per step of a pixel. */
export const CROWN_STEP_M = 0.2;

export interface CrownMapFrame {
  readonly x0: number;
  readonly z0: number;
  readonly width: number;
}

export const crownRadius = (plants: Plants, i: number): number =>
  plants.height[i]! * CROWN_PER_HEIGHT[plants.species[i]!]! * WIDTHS[plants.look[i]! & LOOK_WIDTH]!;

/** Height of the crowns above the ground, CROWN_STEP_M per step. */
export function drawCrownMap(plants: Plants, { x0, z0, width }: CrownMapFrame): Uint8Array {
  const map = new Uint8Array(CROWN_MAP_SIZE * CROWN_MAP_SIZE);
  const pixel = width / CROWN_MAP_SIZE;
  for (let i = 0; i < plants.count; i++) {
    const u = (plants.x[i]! - x0) / pixel - 0.5;
    const v = (plants.z[i]! - z0) / pixel - 0.5;
    const r = crownRadius(plants, i) / pixel;
    // A crown smaller than a pixel leaves its share of the height there.
    const reach = Math.max(r, 0.5);
    const top = plants.height[i]! * 0.92 * Math.min(1, r / 0.55);
    for (let q = Math.ceil(v - reach); q <= v + reach; q++)
      for (let p = Math.ceil(u - reach); p <= u + reach; p++) {
        if (p < 0 || q < 0 || p >= CROWN_MAP_SIZE || q >= CROWN_MAP_SIZE) continue;
        const off = ((p - u) ** 2 + (q - v) ** 2) / (reach * reach);
        if (off > 1) continue;
        const height = Math.min((top * Math.sqrt(1 - off * 0.75)) / CROWN_STEP_M, 255);
        const at = q * CROWN_MAP_SIZE + p;
        if (height > map[at]!) map[at] = height;
      }
  }
  return map;
}

/** Directions and distances at which a crown looks for taller neighbours, m. */
const LOOKS = Array.from({ length: 8 }, (_, k) => [
  Math.cos((k * Math.PI) / 4),
  Math.sin((k * Math.PI) / 4),
]) as [number, number][];
const LOOK_FAR_M = [6, 11] as const;
/** The way to the sun is tried up to here, m. */
const SUN_REACH_M = 60;

/** Fills `shade` and `open`. `sun` points to the sun; the ground counts as level. */
export function shadePlants(
  plants: Plants,
  map: Uint8Array,
  { x0, z0, width }: CrownMapFrame,
  sun: readonly [number, number, number],
): void {
  const pixel = width / CROWN_MAP_SIZE;
  const crownAt = (x: number, z: number): number => {
    const p = Math.floor((x - x0) / pixel);
    const q = Math.floor((z - z0) / pixel);
    if (p < 0 || q < 0 || p >= CROWN_MAP_SIZE || q >= CROWN_MAP_SIZE) return 0;
    return map[q * CROWN_MAP_SIZE + p]! * CROWN_STEP_M;
  };
  const flat = Math.hypot(sun[0], sun[2]) || 1;
  const rise = sun[1] / flat;
  const sunX = sun[0] / flat;
  const sunZ = sun[2] / flat;
  for (let i = 0; i < plants.count; i++) {
    const x = plants.x[i]!;
    const z = plants.z[i]!;
    const crownBase = plants.height[i]! * 0.45;
    const own = crownRadius(plants, i);
    let hidden = 0;
    for (const far of LOOK_FAR_M) {
      const distance = Math.max(far, own + 2.5);
      for (const look of LOOKS) {
        const other = crownAt(x + look[0] * distance, z + look[1] * distance);
        const above = (other - crownBase) / far;
        if (above > 0) hidden += above / Math.sqrt(1 + above * above) / (LOOKS.length * 2);
      }
    }
    plants.open[i] = 255 * (1 - 0.8 * Math.min(hidden * 1.35, 1));
    let shade = 0;
    for (let d = Math.max(own + 2, 5); d < SUN_REACH_M; d += pixel) {
      const top = crownAt(x + sunX * d, z + sunZ * d) - rise * d;
      if (top > shade) shade = top;
    }
    plants.shade[i] = Math.min(shade / SHADE_STEP_M, 255);
  }
}
