// Read-only inspection helpers behind `window.__bell.world` and `__bell.camera.inspect`,
// used by browser tests and screenshot tools.
import type { Engine } from '@babylonjs/core/Engines/engine';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { LoadedWorld } from '../render/world';
import type { BellDebug } from './bell-debug';

/** A deterministic world-space ray hit (Babylon scene.pickWithRay, not pixel sampling). */
export interface RayHit {
  /** name of the picked mesh */
  mesh: string;
  x: number;
  y: number;
  z: number;
  /** distance from the ray origin in metres */
  distance: number;
}

/**
 * GLB layer of a static mesh: `static/<layer>/…`, or the layer a merged outdoor batch was built
 * from (`mixed` when its sources spanned several). null for non-world meshes.
 */
function layerOf(mesh: { name: string; metadata?: unknown }): string | null {
  const named = /^static\/([^/]+)\//.exec(mesh.name ?? '')?.[1];
  if (named) return named;
  const layer = (mesh.metadata as { layer?: unknown } | null | undefined)?.layer;
  return typeof layer === 'string' ? layer : null;
}

export function createWorldDebug(
  scene: Scene,
  getWorld: () => LoadedWorld | null,
): BellDebug['world'] {
  const hidden = new Set<string>();
  return {
    layers() {
      const layers: Record<string, { meshes: number; triangles: number; hidden: boolean }> = {};
      for (const mesh of getWorld()?.staticMeshes ?? []) {
        const layer = layerOf(mesh);
        if (layer === null) continue;
        const entry = (layers[layer] ??= { meshes: 0, triangles: 0, hidden: hidden.has(layer) });
        entry.meshes += 1;
        entry.triangles += Math.round(mesh.getTotalIndices() / 3);
      }
      return layers;
    },
    hideLayers(layers) {
      hidden.clear();
      for (const layer of layers) hidden.add(layer);
      // setEnabled is independent of isVisible, which outdoor culling owns.
      for (const mesh of getWorld()?.staticMeshes ?? []) {
        const layer = layerOf(mesh);
        if (layer !== null) mesh.setEnabled(!hidden.has(layer));
      }
    },
    pickRay(origin, direction, maxDistance) {
      // Only drawn static world meshes are occlusion targets, never avatars or effects.
      const world = getWorld();
      const statics = new Set(world?.staticMeshes ?? []);
      const ray = new Ray(new Vector3(...origin), new Vector3(...direction), maxDistance);
      // A custom predicate replaces Babylon's default eligibility check, so re-apply
      // enabled+visible here: the probe must only hit what is actually drawn.
      const hit = scene.pickWithRay(
        ray,
        mesh => statics.has(mesh) && mesh.isVisible && mesh.isEnabled(),
      );
      if (!hit?.hit || !hit.pickedMesh || !hit.pickedPoint) return null;
      return {
        mesh: hit.pickedMesh.name,
        x: hit.pickedPoint.x,
        y: hit.pickedPoint.y,
        z: hit.pickedPoint.z,
        distance: hit.distance,
      };
    },
  };
}

export function inspectActiveCamera(
  engine: Engine,
  scene: Scene,
): ReturnType<BellDebug['camera']['inspect']> {
  const camera = scene.activeCamera;
  if (!camera) throw new Error('Cannot inspect camera: scene has no active camera');
  const position = camera.globalPosition;
  const direction = camera.getForwardRay().direction;
  return {
    position: [position.x, position.y, position.z],
    direction: [direction.x, direction.y, direction.z],
    fovRadians: camera.fov,
    fovMode: camera.fovMode,
    near: camera.minZ,
    aspect: engine.getAspectRatio(camera),
  };
}
