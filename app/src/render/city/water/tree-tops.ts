// Heights of everything the water can mirror, on the grid of the height map: ground, houses and the
// crowns of trees, which the height map leaves out. Pure.
import type { HeightfieldMeta } from '../../city-heightfield';

/** Height of a tree of scale 1, by the name of its species in trees.json, m. */
const TREE_HEIGHT_M: Readonly<Record<string, number>> = {
  spruce: 13,
  oak: 10.2,
  poplar: 14,
  birch: 11,
  linden: 11,
  willow: 9.4,
};
const OTHER_HEIGHT_M = 11;
/** Half of a crown over the height of the tree; the narrow ones by name. */
const CROWN_SHARE = 0.27;
const NARROW_SHARE: Readonly<Record<string, number>> = { poplar: 0.1, spruce: 0.17, birch: 0.19 };

/** Top of a tree (absolute) and half of its crown: x, z, y, radius. */
export type TreeTops = Float32Array;

export interface TreesFile {
  species: string[];
  /** x, foot y, z, scale, species, yaw. */
  trees: readonly (readonly number[])[];
}

export function topsOfTreesFile({ species, trees }: TreesFile): TreeTops {
  const tops = new Float32Array(trees.length * 4);
  trees.forEach(([x, y, z, scale, kind], i) => {
    const name = species[kind!] ?? '';
    const height = scale! * (TREE_HEIGHT_M[name] ?? OTHER_HEIGHT_M);
    tops.set([x!, z!, y! + height, height * (NARROW_SHARE[name] ?? CROWN_SHARE)], i * 4);
  });
  return tops;
}

const VEGETATION_MAGIC = 0x31474556;
const VEGETATION_HEAD_BYTES = 20;
const HEIGHT_STEP_M = 0.2;

/** The plants of a package with `vegetation.bin`; `groundAt` gives the feet. */
export function topsOfVegetation(
  file: ArrayBuffer,
  groundAt: (x: number, z: number) => number,
): TreeTops {
  const view = new DataView(file);
  if (file.byteLength < VEGETATION_HEAD_BYTES || view.getUint32(0, true) !== VEGETATION_MAGIC)
    throw new Error('vegetation.bin: wrong head');
  const cellM = view.getUint16(4, true);
  const side = view.getUint16(6, true);
  const x0 = view.getInt32(8, true);
  const z0 = view.getInt32(12, true);
  const count = view.getUint32(16, true);
  const body = VEGETATION_HEAD_BYTES + side * side * 2;
  if (file.byteLength < body + count * 4) throw new Error('vegetation.bin: the file is cut off');
  const bytes = new Uint8Array(file);
  const tops = new Float32Array(count * 4);
  let plant = 0;
  for (let cell = 0; cell < side * side; cell++) {
    const last = plant + view.getUint16(VEGETATION_HEAD_BYTES + cell * 2, true);
    if (last > count) throw new Error('vegetation.bin: too many plants');
    for (; plant < last; plant++) {
      const x = x0 + ((cell % side) + bytes[body + plant]! / 256) * cellM;
      const z = z0 + (Math.floor(cell / side) + bytes[body + count + plant]! / 256) * cellM;
      const height = bytes[body + 2 * count + plant]! * HEIGHT_STEP_M;
      tops.set([x, z, groundAt(x, z) + height, height * CROWN_SHARE], plant * 4);
    }
  }
  if (plant !== count) throw new Error('vegetation.bin: missing plants');
  return tops;
}

/** One byte per texel: height of the top over `rangeM`. `heights` = pixels of the height map. */
export function drawTops(
  { size, x0, z0, width, heightScale, groundRange }: HeightfieldMeta,
  heights: Uint8Array | Uint8ClampedArray,
  trees: TreeTops,
  rangeM: number,
): Uint8Array {
  const out = new Uint8Array(size * size);
  const step = 255 / rangeM;
  for (let i = 0; i < out.length; i++)
    out[i] = Math.min(
      255,
      Math.round(
        (heights[i * 4 + 1]! / 255) * groundRange * step + heights[i * 4]! * heightScale * step,
      ),
    );
  const texel = width / size;
  for (let t = 0; t < trees.length; t += 4) {
    const u = (trees[t]! - x0) / texel - 0.5;
    const v = (trees[t + 1]! - z0) / texel - 0.5;
    const top = trees[t + 2]!;
    // A thin crown still reaches the nearest texel, lower the farther that is: the filter between
    // texels makes a spire of it.
    const radius = Math.max(trees[t + 3]! / texel, 0.75);
    const falls = Math.max(1.05 * trees[t + 3]!, trees[t + 3]! < texel / 2 ? 4 : 0);
    for (let iz = Math.max(0, Math.ceil(v - radius)); iz <= Math.min(size - 1, v + radius); iz++)
      for (
        let ix = Math.max(0, Math.ceil(u - radius));
        ix <= Math.min(size - 1, u + radius);
        ix++
      ) {
        const off = ((ix - u) ** 2 + (iz - v) ** 2) / (radius * radius);
        if (off > 1) continue;
        const byte = Math.min(255, Math.round((top - falls * off) * step));
        if (byte > out[iz * size + ix]!) out[iz * size + ix] = byte;
      }
  }
  return out;
}
