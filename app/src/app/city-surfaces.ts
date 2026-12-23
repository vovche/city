import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { buildWaterTile, type PreparedSurface } from '../drive/surface-arrays';
import type { SurfaceIndex } from '../drive/surface-index';
import { waterTrianglesFromMeshes, type WaterField } from '../drive/water-field';
import { matchTileSurfaces } from '../render/surface-match';
import type { TileBudget } from '../render/tile-budget';
import type { PreparedTileSurfaces } from '../render/tile-surfaces';

type Layer = PreparedSurface | null | undefined;

function stageGround(
  id: string,
  meshes: readonly AbstractMesh[],
  index: SurfaceIndex,
  layer: Layer,
) {
  const previous = index.captureTile?.(id);
  const restore = previous !== undefined ? index.stagePreparedTile?.(id, previous) : undefined;
  if (layer !== undefined && index.stagePreparedTile) {
    try {
      return { install: index.stagePreparedTile(id, layer), restore, direct: true };
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
    }
  }
  return { install: index.stageTile(id, meshes), restore, direct: false };
}

function stageWater(
  id: string,
  meshes: readonly AbstractMesh[],
  field: WaterField | null,
  layer: Layer,
) {
  if (!field) return;
  const previous = field.captureTile?.(id);
  const restore = previous !== undefined ? field.stagePreparedTile?.(id, previous) : undefined;
  if (layer !== undefined && field.stagePreparedTile) {
    try {
      return { install: field.stagePreparedTile(id, layer), restore, direct: true };
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
    }
  }
  const triangles = waterTrianglesFromMeshes(meshes);
  const install = field.stagePreparedTile
    ? field.stagePreparedTile(id, buildWaterTile(triangles))
    : () => field.addTile(id, triangles);
  return { install, restore, direct: false };
}

export async function stageCitySurfaces(
  id: string,
  meshes: readonly AbstractMesh[],
  plan: PreparedTileSurfaces | undefined,
  index: SurfaceIndex,
  getWater: () => WaterField | null,
  budget: TileBudget,
) {
  const beforeMatch = budget.checkpoint();
  if (beforeMatch) await beforeMatch;
  const matched = budget.charge(meshes, m => matchTileSurfaces(plan, m));
  const beforeGround = budget.checkpoint();
  if (beforeGround) await beforeGround;
  const ground = budget.charge(meshes, m => stageGround(id, m, index, matched.ground));
  const beforeWater = budget.checkpoint();
  if (beforeWater) await beforeWater;
  const field = getWater();
  const water = budget.charge(meshes, m => stageWater(id, m, field, matched.water));
  return { ground, water, field };
}

export function stageChangedCitySurfaces(
  changed: readonly { id: string; meshes: readonly AbstractMesh[] }[],
  index: SurfaceIndex,
  field: WaterField | null,
) {
  const probes = changed.map(({ id, meshes }) => ({
    ground: index.stageTile(id, meshes),
    water: stageWater(id, meshes, field, undefined)?.install,
  }));
  return () => {
    for (const probe of probes) {
      probe.ground();
      probe.water?.();
    }
  };
}
