// Looks at the built map from straight above and writes what it sees as numbers: the colour of the
// roofs, roads and lawns and the shares of water, forest and houses per cell. First step of the far
// land (compose-land.py makes the pictures from it).
//
// bun tools/horizon/raster-map.ts <map package> <out dir>
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer';
import { groundKindOf, GROUND_KIND } from '../../src/render/city/ground-kinds';
import { LOOK_KIND } from '../../src/render/city/look-kinds';
import { lookRule } from '../../src/render/city/look-rules';
import { bucketOf, isBakedCar } from '../../src/render/city/page-classify';
import { BUCKET, type PageLook } from '../../src/render/city/page-format';
import { readTile } from '../../src/render/city/page-source';
import { decodeMeshoptGlb, type MeshoptLike } from '../../src/render/tile-decode';
import { repairTileBuffer } from '../../src/render/tile-repair-buffer';

/** Windows of the far land around the middle of the town: half a side, m; cells of the result. */
const WINDOWS = {
  region: { half: 15640, cells: 2048, fine: 4 },
  town: { half: 5120, cells: 2048, fine: 2 },
} as const;
/** A result cell: colour r g b (linear), then shares of seen things. */
const SHARES = ['seen', 'water', 'forest', 'house', 'road'] as const;
/** Pictures of walls and signs, seen from above: what a dusty roof reflects. */
const PICTURE_TONE = [0.3, 0.29, 0.27];
/** The look rules leave water to its own shader. */
const WATER_TONE = [0.02, 0.03, 0.02];

const [root, out] = process.argv.slice(2) as [string, string];
const { surfaces } = JSON.parse(
  readFileSync(new URL('../../public/assets/surfaces/surfaces.json', import.meta.url), 'utf8'),
) as { surfaces: { name: string; mean: [number, number, number] }[] };
const means = new Map(surfaces.map(({ name, mean }) => [name, mean]));

interface Material {
  tone: readonly number[];
  share: number;
}
const known = new Map<string, number>();
const materials: Material[] = [{ tone: [0, 0, 0], share: -1 }];

/** Number of a material as the raster stores it; 0 = the picture from space knows better. */
function materialOf(look: PageLook): number {
  if (look.name === 'terrain' || isBakedCar(look.name)) return 0;
  const key = `${look.name}|${look.colour.join()}`;
  const before = known.get(key);
  if (before !== undefined) return before;
  const rule = lookRule(look);
  const bucket = bucketOf(look.name);
  const tone =
    bucket === BUCKET.water
      ? WATER_TONE
      : rule.kind === LOOK_KIND.picture
        ? PICTURE_TONE
        : rule.tone === 'scan'
          ? means.get(rule.surface)!
          : rule.tone === 'paint'
            ? look.colour.slice(0, 3)
            : rule.tone;
  const kind = groundKindOf(look.name);
  const share =
    bucket === BUCKET.water
      ? 1
      : bucket !== BUCKET.ground
        ? 3
        : kind === GROUND_KIND.forest
          ? 2
          : kind === GROUND_KIND.asphalt || kind === GROUND_KIND.track
            ? 4
            : 0;
  materials.push({ tone, share });
  known.set(key, materials.length - 1);
  return materials.length - 1;
}

/** Keeps the highest triangle per pixel. */
function createRaster(half: number, side: number) {
  const height = new Float32Array(side * side).fill(-1e9);
  const what = new Uint16Array(side * side);
  const scale = side / (2 * half);
  return {
    what,
    draw(p: Float32Array, indices: ArrayLike<number>, material: number, lift: number) {
      for (let t = 0; t + 2 < indices.length; t += 3) {
        const [a, b, c] = [indices[t]! * 3, indices[t + 1]! * 3, indices[t + 2]! * 3];
        const ax = (p[a]! + half) * scale - 0.5;
        const az = (p[a + 2]! + half) * scale - 0.5;
        const bx = (p[b]! + half) * scale - 0.5 - ax;
        const bz = (p[b + 2]! + half) * scale - 0.5 - az;
        const cx = (p[c]! + half) * scale - 0.5 - ax;
        const cz = (p[c + 2]! + half) * scale - 0.5 - az;
        const det = bx * cz - cx * bz;
        if (Math.abs(det) < 1e-9) continue;
        const x1 = Math.min(side - 1, Math.floor(ax + Math.max(0, bx, cx)));
        const z1 = Math.min(side - 1, Math.floor(az + Math.max(0, bz, cz)));
        for (let z = Math.max(0, Math.ceil(az + Math.min(0, bz, cz))); z <= z1; z++)
          for (let x = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx))); x <= x1; x++) {
            const u = ((x - ax) * cz - (z - az) * cx) / det;
            const v = ((z - az) * bx - (x - ax) * bz) / det;
            if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
            const y = p[a + 1]! + u * (p[b + 1]! - p[a + 1]!) + v * (p[c + 1]! - p[a + 1]!) + lift;
            const at = z * side + x;
            if (y <= height[at]!) continue;
            height[at] = y;
            what[at] = material;
          }
      }
    },
  };
}

const rasters = Object.entries(WINDOWS).map(([name, w]) => ({
  name,
  ...w,
  raster: createRaster(w.half, w.cells * w.fine),
}));

interface Chunk {
  id: string;
  glb: string;
}
const { chunks } = JSON.parse(readFileSync(`${root}/chunks.json`, 'utf8')) as { chunks: Chunk[] };
await MeshoptDecoder.ready;
for (const { glb } of chunks) {
  const bytes = readFileSync(`${root}/${glb}`);
  const file = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const { parts, looks } = readTile(
    repairTileBuffer(await decodeMeshoptGlb(file as ArrayBuffer, MeshoptDecoder as MeshoptLike)),
  );
  for (const { look, positions, indices, material } of parts) {
    const bucket = bucketOf(material);
    if (bucket === BUCKET.detail || bucket === BUCKET.masked) continue;
    const number = materialOf(looks[look]!);
    // Flat layers lie centimetres apart and roads of the region run under its ground.
    const lift = bucket === BUCKET.ground && number ? 0.3 : bucket === BUCKET.water ? 1 : 0;
    for (const { raster } of rasters)
      raster.draw(positions, indices, number, material.startsWith('region_road') ? 4 : lift);
  }
}

for (const { name, cells, fine, raster } of rasters) {
  const width = 3 + SHARES.length;
  const sums = new Float32Array(cells * cells * width);
  const side = cells * fine;
  const weight = 1 / (fine * fine);
  for (let z = 0, at = 0; z < side; z++)
    for (let x = 0; x < side; x++, at++) {
      const material = raster.what[at]!;
      if (!material) continue;
      const o = (Math.floor(z / fine) * cells + Math.floor(x / fine)) * width;
      const { tone, share } = materials[material]!;
      for (let k = 0; k < 3; k++) sums[o + k] = sums[o + k]! + tone[k]! * weight;
      sums[o + 3] = sums[o + 3]! + weight;
      if (share) sums[o + 3 + share] = sums[o + 3 + share]! + weight;
    }
  writeFileSync(`${out}/${name}.f32`, new Uint8Array(sums.buffer));
  console.log(name, cells, 'cells,', width, 'numbers each');
}
console.log(
  [...known].map(([key, i]) => `${key} ${materials[i]!.tone.map(v => v.toFixed(3))}`).join('\n'),
);
