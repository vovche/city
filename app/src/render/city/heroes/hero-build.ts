// From the file of a full landmark model to a page of its own at its place in the town. Pure, runs
// in the worker.
import { decodeMeshoptGlb, type MeshoptLike } from '../../tile-decode';
import type { CityPage } from '../page-format';
import { packPage } from '../page-pack';
import { readTile, type SourcePart, type TileSource } from '../page-source';
import { kitName, metreUvs, paneUvs } from './hero-looks';
import { STANDING, heroPage, heroThing } from './hero-names';
import { KIT_NAME } from './kit-name';

/** Where a model stands: world place of its origin, and its turn from +x (east) to +z (south). */
export interface HeroPlace {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Heights of the ground around it on a square grid, rows from north to south, m. */
export interface HeroGround {
  x0: number;
  z0: number;
  step: number;
  /** Points per side. */
  side: number;
  heights: Float32Array;
}

export interface HeroQuery {
  id: string;
  place: HeroPlace;
  ground: HeroGround;
}

/** Room around the model inside its page, m: frames of a page are squares. */
const MARGIN_M = 1;

export function placePart(part: SourcePart, { x, y, z, yaw }: HeroPlace): void {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const { positions: p, normals: n } = part;
  for (let i = 0; i < p.length; i += 3) {
    const px = p[i]!;
    const pz = p[i + 2]!;
    p[i] = x + c * px - s * pz;
    p[i + 1] = p[i + 1]! + y;
    p[i + 2] = z + s * px + c * pz;
    const nx = n[i]!;
    const nz = n[i + 2]!;
    n[i] = c * nx - s * nz;
    n[i + 2] = s * nx + c * nz;
  }
}

/** Kit names and coordinates in metres for every part, before it is turned to its place. */
export function dressModel(source: TileSource): TileSource {
  if (source.looks.some(({ image }) => image)) throw new Error('The model has pictures');
  const looks = source.looks.map(look => ({ ...look, name: kitName(look) }));
  const parts = source.parts.map(part => {
    const { name } = looks[part.look]!;
    const own = part.uv && KIT_NAME.test(source.looks[part.look]!.name);
    const uv = own ? part.uv : name.startsWith('glass') ? paneUvs(part) : metreUvs(part);
    return { ...part, uv, material: STANDING + name };
  });
  return { looks, parts };
}

/** Square around everything, m: x0, z0, x1, z1. */
export function squareAround(parts: readonly Pick<SourcePart, 'positions'>[]) {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { positions } of parts)
    for (let i = 0; i < positions.length; i += 3) {
      x0 = Math.min(x0, positions[i]!);
      x1 = Math.max(x1, positions[i]!);
      z0 = Math.min(z0, positions[i + 2]!);
      z1 = Math.max(z1, positions[i + 2]!);
    }
  const half = Math.max(x1 - x0, z1 - z0) / 2 + MARGIN_M;
  const x = (x0 + x1) / 2;
  const z = (z0 + z1) / 2;
  return [x - half, z - half, x + half, z + half] as const;
}

export function groundReader({ x0, z0, step, side, heights }: HeroGround) {
  const at = (ix: number, iz: number): number => heights[iz * side + ix]!;
  return (x: number, z: number): number => {
    const gx = Math.min(side - 1.001, Math.max(0, (x - x0) / step));
    const gz = Math.min(side - 1.001, Math.max(0, (z - z0) / step));
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    return (
      (at(ix, iz) * (1 - fx) + at(ix + 1, iz) * fx) * (1 - fz) +
      (at(ix, iz + 1) * (1 - fx) + at(ix + 1, iz + 1) * fx) * fz
    );
  };
}

export function packHero(source: TileSource, { id, place, ground }: HeroQuery): CityPage {
  const { looks, parts } = dressModel(source);
  for (const part of parts) placePart(part, place);
  return packPage(
    { looks, parts },
    { things: [{ kind: 'hero', id: heroThing(id) }], owners: parts.map(() => 1) },
    { id: heroPage(id), variant: 'near', bounds: squareAround(parts) },
    groundReader(ground),
  );
}

export const buildHero = async (
  file: ArrayBuffer,
  decoder: MeshoptLike,
  query: HeroQuery,
): Promise<CityPage> => packHero(readTile(await decodeMeshoptGlb(file, decoder)), query);
