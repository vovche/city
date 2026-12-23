// Finds the visible tile meshes without Babylon's per-mesh walk.
//
// Every frame Babylon asks each mesh of the scene for its LOD, readiness, scaling, matrix and
// bounds. Tile meshes are frozen: none of that ever changes. Their world boxes are kept in one flat
// array here, tested against the view, and only the visible ones are handed to the renderer, in the
// form Babylon itself would. Moving, instanced and unknown meshes still take the normal walk.
//
// The box test is also tighter than Babylon's default sphere test: a 900 m road beside the view is
// no longer drawn off-screen. This reads Babylon internals, see `tests/unit/static-tiles.test.ts`.
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Plane } from '@babylonjs/core/Maths/math.plane';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { LoadedWorld } from './world';

/** minX, minY, minZ, maxX, maxY, maxZ */
const BOX = 6;
/**
 * Rare changes nobody signals (a mesh gets an LOD, instances or another shape) are found by looking
 * at this many meshes again every frame: the whole city within about two seconds.
 */
const RECHECKED_PER_FRAME = 16;

interface SceneInternals {
  _activeMeshes: { push(mesh: AbstractMesh): void };
  _totalVertices: { addCount(count: number, fetchResult: boolean): void };
  _evaluateSubMesh(
    subMesh: SubMesh,
    mesh: AbstractMesh,
    initialMesh: AbstractMesh,
    forcePush: boolean,
  ): void;
}
interface MeshInternals {
  _activate(renderId: number, intermediate: boolean): boolean;
  _internalAbstractMeshDataInfo: { _isActive: boolean; _onlyForInstances: boolean };
}

/** Its place, shape and way of drawing are fixed, so one stored box says when it is in view. */
export function isStaticTileMesh(mesh: AbstractMesh): mesh is Mesh {
  return (
    mesh instanceof Mesh &&
    mesh.isWorldMatrixFrozen &&
    mesh.doNotSyncBoundingInfo &&
    !mesh.alwaysSelectAsActiveMesh &&
    !mesh.hasInstances &&
    !mesh.hasThinInstances &&
    !mesh.hasLODLevels &&
    !mesh.skeleton &&
    !mesh.morphTargetManager &&
    !mesh.actionManager &&
    !mesh.billboardMode &&
    !mesh.edgesRenderer &&
    !mesh.isBlocked &&
    !!mesh.subMeshes?.length
  );
}

/** True when the box lies wholly behind one of the view planes. */
export function boxOutside(boxes: Float64Array, at: number, planes: readonly Plane[]): boolean {
  for (const { normal, d } of planes) {
    const x = boxes[normal.x >= 0 ? at + 3 : at]!;
    const y = boxes[normal.y >= 0 ? at + 4 : at + 1]!;
    const z = boxes[normal.z >= 0 ? at + 5 : at + 2]!;
    if (normal.x * x + normal.y * y + normal.z * z + d < 0) return true;
  }
  return false;
}

/** Switch for comparing pictures and timings. */
export const staticTiles = { enabled: true };

/** `getWorld` returns null while meshes may change under the hands of the editor. */
export function installStaticTiles(scene: Scene, getWorld: () => LoadedWorld | null): void {
  const internals = scene as unknown as SceneInternals;
  const everyMesh = scene.getActiveMeshCandidates;
  /** Meshes for Babylon's own walk; the shape its candidate list has. */
  const others: { data: AbstractMesh[]; length: number } = { data: [], length: 0 };
  let tiles: Mesh[] = [];
  let owned = new Set<AbstractMesh>();
  let boxes = new Float64Array(0);
  let tileVertices = 0;
  let known: { world: LoadedWorld; meshes: number; outdoor: number; count: number } | null = null;
  let cursor = 0;
  let active = false;
  /** Every mesh that is in `others`: a loading tile adds and drops hundreds before it is shown. */
  const listed = new Set<AbstractMesh>();
  let dropped = false;
  // Removal is reported at once, adding is not: new meshes are the tail of `scene.meshes`.
  const removed = scene.onMeshRemovedObservable.add(mesh => {
    if (!known) return;
    if (listed.delete(mesh)) {
      known.count--;
      dropped = true;
    } else if (owned.has(mesh)) known = null;
  });

  /** Keeps `others` in step with meshes that came and went without a new tile being shown. */
  const updateOthers = (seen: { count: number }): void => {
    if (dropped) others.data = others.data.filter(mesh => listed.has(mesh));
    dropped = false;
    for (; seen.count < scene.meshes.length; seen.count++) {
      const mesh = scene.meshes[seen.count]!;
      listed.add(mesh);
      others.data.push(mesh);
    }
    others.length = others.data.length;
  };

  const rebuild = (world: LoadedWorld): void => {
    owned = new Set();
    listed.clear();
    dropped = false;
    for (const meshes of world.chunkMeshes.values())
      for (const mesh of meshes) if (!mesh.isDisposed() && isStaticTileMesh(mesh)) owned.add(mesh);
    tiles = [];
    others.data = [];
    for (const mesh of scene.meshes)
      if (owned.has(mesh)) tiles.push(mesh as Mesh);
      else {
        others.data.push(mesh);
        listed.add(mesh);
      }
    others.length = others.data.length;
    // The renderer sorts by material anyway; a list that is already sorted costs it far less.
    tiles.sort((a, b) => (a.material?.uniqueId ?? 0) - (b.material?.uniqueId ?? 0));
    if (boxes.length < tiles.length * BOX) boxes = new Float64Array(tiles.length * BOX * 1.5);
    tileVertices = 0;
    tiles.forEach((mesh, i) => {
      const { minimumWorld: min, maximumWorld: max } = mesh.getBoundingInfo().boundingBox;
      boxes.set([min.x, min.y, min.z, max.x, max.y, max.z], i * BOX);
      tileVertices += mesh.getTotalVertices();
    });
    known = {
      world,
      meshes: world.meshRevision,
      outdoor: world.outdoorRevision,
      count: scene.meshes.length,
    };
    cursor = 0;
  };

  /** Looks at the next few meshes; false when one is no longer what the list says. */
  const stillTrue = (): boolean => {
    for (let n = Math.min(RECHECKED_PER_FRAME, tiles.length); n > 0; n--) {
      cursor = (cursor + 1) % tiles.length;
      const mesh = tiles[cursor]!;
      const at = cursor * BOX;
      const { minimumWorld: min, maximumWorld: max } = mesh.getBoundingInfo().boundingBox;
      if (
        !isStaticTileMesh(mesh) ||
        min.x !== boxes[at] ||
        min.y !== boxes[at + 1] ||
        min.z !== boxes[at + 2] ||
        max.x !== boxes[at + 3] ||
        max.y !== boxes[at + 4] ||
        max.z !== boxes[at + 5]
      )
        return false;
    }
    return true;
  };

  scene.getActiveMeshCandidates = () => {
    const world = staticTiles.enabled && !scene.skipFrustumClipping ? getWorld() : null;
    active = world !== null;
    if (!world) return everyMesh();
    if (
      known?.world !== world ||
      known.meshes !== world.meshRevision ||
      known.outdoor !== world.outdoorRevision ||
      !stillTrue()
    )
      rebuild(world);
    else if (dropped || known.count !== scene.meshes.length) updateOthers(known);
    return others;
  };

  const show = (mesh: Mesh, camera: Camera, renderId: number): void => {
    internals._activeMeshes.push(mesh);
    camera.getActiveMeshes().push(mesh);
    const m = mesh as unknown as MeshInternals;
    m._activate(renderId, false);
    m._internalAbstractMeshDataInfo._onlyForInstances = false;
    m._internalAbstractMeshDataInfo._isActive = true;
    const single = mesh.subMeshes.length === 1;
    for (const subMesh of mesh.subMeshes) internals._evaluateSubMesh(subMesh, mesh, mesh, single);
  };

  const evaluated = scene.onAfterActiveMeshesEvaluationObservable.add(() => {
    const camera = scene.activeCamera;
    if (!active || !camera) return;
    const planes = scene.frustumPlanes;
    const renderId = scene.getRenderId();
    internals._totalVertices.addCount(tileVertices, false);
    for (let i = 0; i < tiles.length; i++) {
      if (boxOutside(boxes, i * BOX, planes)) continue;
      const mesh = tiles[i]!;
      if (
        mesh.isVisible &&
        mesh.visibility > 0 &&
        (mesh.layerMask & camera.layerMask) !== 0 &&
        mesh.isEnabled()
      )
        show(mesh, camera, renderId);
    }
  });

  scene.onDisposeObservable.addOnce(() => {
    removed.remove();
    evaluated.remove();
  });
}
