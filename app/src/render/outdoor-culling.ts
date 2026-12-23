// Hides static geometry beyond the fog distance. Fog already paints those fragments in the sky
// colour, so drawing them is wasted work. The cutoff follows scene.fogEnd live, so a quality
// switch is respected.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { LoadedWorld } from './world';

/** Leave a little margin: cull only when the fog has fully swallowed the mesh. */
export const OUTDOOR_CULL_FOG_FACTOR = 1.2;
/** Camera height at which the altitude factor reaches its 2× ceiling, m. */
export const ALTITUDE_FULL_M = 1000;
/**
 * The city haze thins with altitude (classic-look: density falls off over ~700 m), so from the
 * air the same fog end hides less. Scale the cutoff up with camera height — never below 1× at
 * walking/driving height, up to 2× at `ALTITUDE_FULL_M` and above — so loaded tiles do not pop
 * against the horizon skirt from the fly camera. This only widens the visibility cutoff inside
 * the streamed ring; the ring itself is the streamer's (city-streamer caps radii to the view
 * distance without an altitude factor), so at altitude the streamer stays the limiter.
 */
export function cullAltitudeFactor(heightM: number): number {
  return 1 + Math.min(Math.max(heightM, 0) / ALTITUDE_FULL_M, 1);
}
/**
 * Cull limits are compared as floats in the recompute gate below; a sub-metre climb changes
 * the raw limit every frame and would defeat the gate. Bucket the limit to this step (m):
 * the cutoff moves by at most half a step, and scans happen only on a bucket (or position)
 * change.
 */
export const CULL_LIMIT_STEP_M = 25;
export function quantizeCullLimit(limitM: number): number {
  return Math.round(limitM / CULL_LIMIT_STEP_M) * CULL_LIMIT_STEP_M;
}
/** Recompute distances only after the viewer moved this far, not every frame. */
const VIEWER_STEP_M = 1;

interface OutdoorEntry {
  mesh: AbstractMesh;
  x: number;
  y: number;
  z: number;
  /** world-space bounding radius */
  radius: number;
}

export interface OutdoorCulling {
  update(): void;
}

function radiusScale(mesh: AbstractMesh): number {
  const m = mesh.getWorldMatrix().m;
  const x = Math.hypot(m[0]!, m[1]!, m[2]!);
  const y = Math.hypot(m[4]!, m[5]!, m[6]!);
  const z = Math.hypot(m[8]!, m[9]!, m[10]!);
  return Math.max(x, y, z);
}

function buildEntries(world: LoadedWorld): OutdoorEntry[] {
  return world.outdoorMeshes.map(mesh => {
    mesh.computeWorldMatrix(true);
    const sphere = mesh.getBoundingInfo().boundingSphere;
    const m = mesh.getWorldMatrix().m;
    // Transform the local sphere centre into world space without allocating a Vector3 per mesh.
    const x = sphere.center.x;
    const y = sphere.center.y;
    const z = sphere.center.z;
    return {
      mesh,
      x: m[0]! * x + m[4]! * y + m[8]! * z + m[12]!,
      y: m[1]! * x + m[5]! * y + m[9]! * z + m[13]!,
      z: m[2]! * x + m[6]! * y + m[10]! * z + m[14]!,
      radius: sphere.radius * radiusScale(mesh),
    };
  });
}

/**
 * Distance-culls `world.outdoorMeshes` around the active camera. Meshes that were hidden before
 * (for example the unfadeable grass clumps) stay hidden: culling only owns its own hides.
 */
export function createOutdoorCulling(
  scene: Scene,
  getWorld: () => LoadedWorld | null,
): OutdoorCulling {
  let entries: OutdoorEntry[] = [];
  let cachedWorld: LoadedWorld | null = null;
  let cachedRevision = -1;
  let lastLimit = Number.NaN;
  let lastX = Number.NaN;
  let lastY = Number.NaN;
  let lastZ = Number.NaN;
  // A streamed mesh can survive many revisions while out of range. Its current isVisible is
  // then our own hide, not its original state. Track that state until the camera returns without
  // keeping unloaded meshes alive or toggling every distant mesh on each tile publication.
  const culled = new WeakMap<AbstractMesh, boolean>();

  const sync = (world: LoadedWorld): void => {
    entries = buildEntries(world);
    cachedWorld = world;
    cachedRevision = world.outdoorRevision;
  };

  return {
    update() {
      const world = getWorld();
      const camera = scene.activeCamera;
      if (!world || !camera) return;
      const limit = quantizeCullLimit(
        scene.fogEnd * OUTDOOR_CULL_FOG_FACTOR * cullAltitudeFactor(camera.position.y),
      );
      const { x, y, z } = camera.position;
      const moved = Math.hypot(x - lastX, y - lastY, z - lastZ);
      const sameWorld = cachedWorld === world && cachedRevision === world.outdoorRevision;
      if (sameWorld && limit === lastLimit && moved < VIEWER_STEP_M) return;
      if (!sameWorld) sync(world);
      lastLimit = limit;
      lastX = x;
      lastY = y;
      lastZ = z;
      for (const entry of entries) {
        const reach = limit + entry.radius;
        const dx = entry.x - x;
        const dy = entry.y - y;
        const dz = entry.z - z;
        const hidden = dx * dx + dy * dy + dz * dz > reach * reach;
        const original = culled.get(entry.mesh);
        if (hidden && original === undefined) {
          culled.set(entry.mesh, entry.mesh.isVisible);
          entry.mesh.isVisible = false;
        } else if (!hidden && original !== undefined) {
          entry.mesh.isVisible = original;
          culled.delete(entry.mesh);
        }
      }
    },
  };
}
