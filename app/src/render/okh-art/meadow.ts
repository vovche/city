/**
 * Dense grass and flowers around the player. Every square of the meadow is one draw call whose
 * buffers are written once; wind, thinning and the fade at the edge happen in the shader, so a
 * moving camera costs nothing until a new square comes into reach.
 */
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { layerBit } from '../layers';
import type { Quality } from '../quality-levels';
import type { TileIndex } from './detail-index';
import { MEADOW_CELL_M, meadowPatchKey, planMeadowCell, type MeadowPlan } from './meadow-field';
import { applyTuft, createMeadowMaterial, MEADOW_TINT } from './meadow-material';

/** `low` keeps its frame for the city: only the sparse weeds of detail-field.ts grow there. */
const PROFILE: Record<Quality, { radius: number; spacing: number } | null> = {
  low: null,
  medium: { radius: 28, spacing: 0.52 },
  high: { radius: 62, spacing: 0.38 },
};
/** All tufts of a square are drawn up to this distance, then ever fewer. */
const FULL_M = 6;
/** Share of the tufts left at the far edge. */
const FAR_SHARE = 0.15;
/** Room above and around the soil of a square for its blades, m. */
const BLADES_M = 1;
const CELL_KEY_OFFSET = 32768;
const CELL_KEY_STRIDE = 65536;

interface Cell {
  cx: number;
  cz: number;
  patch: number;
  /** Null where nothing grows. */
  mesh: Mesh | null;
  count: number;
  y: number;
  stale: boolean;
}

export interface Meadow {
  /** Continues planting until the deadline (performance.now() ms). */
  update(tiles: readonly TileIndex[], eye: Vector3, quality: Quality, deadline: number): void;
  /** The ground of a patch changed: its squares are planted again. */
  replant(patch: number): void;
  clear(): void;
  dispose(): void;
}

export function createMeadow(scene: Scene): Meadow {
  const cells = new Map<number, Cell>();
  const look = createMeadowMaterial(scene);
  let quality: Quality | undefined;
  let job: { cx: number; cz: number; steps: Generator<void, MeadowPlan | null> } | undefined;

  const cellKey = (cx: number, cz: number) =>
    (cx + CELL_KEY_OFFSET) * CELL_KEY_STRIDE + (cz + CELL_KEY_OFFSET);

  function plant(cx: number, cz: number, plan: MeadowPlan | null) {
    const key = cellKey(cx, cz);
    cells.get(key)?.mesh?.dispose();
    const cell: Cell = {
      cx,
      cz,
      patch: meadowPatchKey(cx, cz),
      mesh: null,
      count: plan?.count ?? 0,
      y: plan ? (plan.minY + plan.maxY) / 2 : 0,
      stale: false,
    };
    cells.set(key, cell);
    if (!plan) return;
    const mesh = (cell.mesh = new Mesh('city-meadow', scene));
    applyTuft(mesh);
    mesh.metadata = { cityLayer: 'ground' };
    mesh.layerMask = layerBit('ground');
    mesh.isPickable = false;
    mesh.doNotSyncBoundingInfo = true;
    mesh.freezeWorldMatrix();
    mesh.material = look.material;
    mesh.thinInstanceSetBuffer('matrix', plan.matrices, 16, true);
    mesh.thinInstanceSetBuffer(MEADOW_TINT, plan.tints, 4, true);
    const x = cx * MEADOW_CELL_M,
      z = cz * MEADOW_CELL_M;
    mesh.setBoundingInfo(
      new BoundingInfo(
        new Vector3(x - BLADES_M, plan.minY - BLADES_M, z - BLADES_M),
        new Vector3(
          x + MEADOW_CELL_M + BLADES_M,
          plan.maxY + BLADES_M,
          z + MEADOW_CELL_M + BLADES_M,
        ),
      ),
    );
  }

  /** Distance from the eye to the nearest point of a square. */
  function distance(cx: number, cz: number, y: number, eye: Vector3) {
    const x = cx * MEADOW_CELL_M,
      z = cz * MEADOW_CELL_M;
    const dx = Math.max(x - eye.x, 0, eye.x - x - MEADOW_CELL_M);
    const dz = Math.max(z - eye.z, 0, eye.z - z - MEADOW_CELL_M);
    return Math.hypot(dx, dz, eye.y - y);
  }

  function clear() {
    job = undefined;
    for (const cell of cells.values()) cell.mesh?.dispose();
    cells.clear();
  }

  /** The nearest square in reach that has not been planted, or has new ground. */
  function next(tiles: readonly TileIndex[], eye: Vector3, radius: number) {
    const reach = Math.ceil(radius / MEADOW_CELL_M);
    const x = Math.floor(eye.x / MEADOW_CELL_M),
      z = Math.floor(eye.z / MEADOW_CELL_M);
    let best = radius;
    let found = false;
    let bx = 0,
      bz = 0;
    for (let cx = x - reach; cx <= x + reach; cx++)
      for (let cz = z - reach; cz <= z + reach; cz++) {
        const d = distance(cx, cz, eye.y, eye);
        if (d >= best) continue;
        const known = cells.get(cellKey(cx, cz));
        if (known && !known.stale) continue;
        const patch = meadowPatchKey(cx, cz);
        if (!tiles.some(tile => tile.buckets.has(patch))) continue;
        best = d;
        bx = cx;
        bz = cz;
        found = true;
      }
    return found ? { cx: bx, cz: bz } : undefined;
  }

  return {
    update(tiles, eye, wanted, deadline) {
      if (wanted !== quality) {
        clear();
        quality = wanted;
      }
      const profile = PROFILE[wanted];
      if (!profile) return;
      look.setRadius(profile.radius);
      for (const [key, cell] of cells) {
        const d = distance(cell.cx, cell.cz, cell.mesh ? cell.y : eye.y, eye);
        if (d > profile.radius + MEADOW_CELL_M) {
          cell.mesh?.dispose();
          cells.delete(key);
        } else if (cell.mesh) {
          const far = Math.min(1, Math.max(0, d - FULL_M) / (profile.radius - FULL_M));
          cell.mesh.thinInstanceCount = Math.ceil(cell.count * (1 - (1 - FAR_SHARE) * far));
          cell.mesh.setEnabled(d < profile.radius);
        }
      }
      while (performance.now() < deadline) {
        if (!job) {
          const at = next(tiles, eye, profile.radius);
          if (!at) return;
          job = { ...at, steps: planMeadowCell(tiles, at.cx, at.cz, profile.spacing) };
        }
        const step = job.steps.next();
        if (!step.done) continue;
        plant(job.cx, job.cz, step.value);
        job = undefined;
      }
    },
    replant(patch) {
      if (job && meadowPatchKey(job.cx, job.cz) === patch) job = undefined;
      for (const cell of cells.values()) if (cell.patch === patch) cell.stale = true;
    },
    clear,
    dispose() {
      clear();
      look.material.dispose();
    },
  };
}
