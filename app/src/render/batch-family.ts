import type { GroundFamily } from './ground-family';
import { classifyMesh, type MeshLayerId } from './layer-families';

/** Largest 16-bit batch. WebGL 2 reserves index 65535 for primitive restart. */
export const MAX_SHORT_VERTICES = 65_535;

/** Fallback tile size when a mesh name carries no exporter bucket (`c<x>_<z>`). */
const FALLBACK_TILE_M = 32;
const BUCKET_PATTERN = /\/c(-?\d+)_(-?\d+)\//;

export function exporterTile(name: string): string | null {
  const match = BUCKET_PATTERN.exec(name);
  return match ? `c${match[1]}_${match[2]}` : null;
}

export function fallbackTile(x: number, z: number): string {
  return `t${Math.floor(x / FALLBACK_TILE_M)}_${Math.floor(z / FALLBACK_TILE_M)}`;
}

/** Baked city parked-car part names (`static/okhtyrka/car_*`); one mesh per part per tile. */
const PARKED_CAR_PARTS = [
  'car_white',
  'car_silver',
  'car_dark',
  'car_red',
  'car_blue',
  'car_green',
  'car_beige',
  'car_brown',
  'car_glass',
  'car_tyre',
  'car_light',
  'car_light_red',
] as const;

export function parkedPart(name: string): string | null {
  for (const part of PARKED_CAR_PARTS) {
    if (name === part || name.endsWith(`/${part}`)) return part;
  }
  return null;
}

export function batchLayer(name: string, materialName: string, canopy: boolean): MeshLayerId {
  // Untextured materials of every layer share one texture key, so the layer must split them.
  return (
    classifyMesh({
      name,
      materials: [materialName],
      ancestors: [],
      treeCanopy: canopy,
    })?.layer ?? 'buildings'
  );
}

export interface BatchFamily {
  tile: string;
  parked: boolean;
  canopy: boolean;
  layer: MeshLayerId;
  ground: GroundFamily;
  diffuseKey: string;
  bumpKey: string;
  transparencyMode: number | null;
  zOffset: number;
  zOffsetUnits: number;
  alphaCutOff: number;
  backFaceCulling: boolean;
  twoSidedLighting: boolean;
  useAlphaFromDiffuseTexture: boolean;
  hasUv: boolean;
  hasUv2: boolean;
  hasColors: boolean;
  sideOrientation: number;
}

export function batchKey({
  tile,
  parked,
  canopy,
  layer,
  ground,
  diffuseKey,
  bumpKey,
  transparencyMode,
  zOffset,
  zOffsetUnits,
  alphaCutOff,
  backFaceCulling,
  twoSidedLighting,
  useAlphaFromDiffuseTexture,
  hasUv,
  hasUv2,
  hasColors,
  sideOrientation,
}: BatchFamily): string {
  return [
    // Parked car parts of a tile merge into one batch (still colour-baked like the rest) so
    // drive/parked-mask.ts can collapse one taken car's triangles by geometry.
    parked ? 'parked-cars' : tile,
    canopy ? 'canopy' : 'plain',
    layer,
    ground,
    diffuseKey,
    bumpKey,
    transparencyMode,
    zOffset,
    zOffsetUnits,
    alphaCutOff.toFixed(4),
    backFaceCulling ? 1 : 0,
    twoSidedLighting ? 1 : 0,
    useAlphaFromDiffuseTexture ? 1 : 0,
    hasUv ? 1 : 0,
    hasUv2 ? 1 : 0,
    hasColors ? 1 : 0,
    sideOrientation,
  ].join('|');
}
