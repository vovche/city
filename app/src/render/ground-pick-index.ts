// Vertical ray picks over the whole scene without Babylon's per-mesh walk.
//
// `scene.pickWithRay` asks every mesh for its material, matrix and bounds, then transforms the ray
// into its space. Tile meshes are frozen, so their ground-plane boxes are kept here in one flat
// array, in the order of `scene.meshes`; only the few meshes under the point get the predicate and
// Babylon's own ray test. The answer is the one `scene.pickWithRay` gives: a box only ever rules a
// mesh out, and a mesh without a trustworthy box is always tested.
import type { Ray } from '@babylonjs/core/Culling/ray';
import type { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import type { PickingInfo } from '@babylonjs/core/Collisions/pickingInfo';
import type { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Observer } from '@babylonjs/core/Misc/observable';
import type { Scene } from '@babylonjs/core/scene';

/** minX, maxX, minZ, maxZ */
const BOX = 4;
/** Local minimum and maximum the box was made of. */
const LOCAL = 6;
/** Covers the rounding of single-precision matrices and boxes some 15 km from the origin, m. */
const MARGIN_M = 0.25;
/** `Matrix.updateFlag` is never negative once a matrix has been written. */
const NO_BOX = -1;
/** Boxes compared with their mesh per task, for the changes nobody signals. */
const CHECKS_PER_TASK = 64;

export interface GroundPickIndex {
  /** Same result as `scene.pickWithRay(ray, accepts)` for a vertical ray; null when nothing is hit. */
  pick(ray: Ray): PickingInfo | null;
}

/** The mesh is frozen for good, as tiles are; anything else is tested by every pick. */
function hasFixedBox(mesh: AbstractMesh): boolean {
  return (
    mesh.doNotSyncBoundingInfo &&
    mesh.isWorldMatrixFrozen &&
    // A frozen mesh whose position was assigned is moved by the next matrix read.
    !(mesh as unknown as { _isDirty: boolean })._isDirty &&
    !mesh.hasThinInstances
  );
}

export function createGroundPickIndex(
  scene: Scene,
  accepts: (mesh: AbstractMesh) => boolean,
): GroundPickIndex {
  let count = 0;
  const meshes: AbstractMesh[] = [];
  const infos: (BoundingInfo | null)[] = [];
  const watchers: (Observer<TransformNode> | null)[] = [];
  let boxes = new Float32Array(0);
  let locals = new Float64Array(0);
  let flags = new Float64Array(0);
  let listChanged = true;
  let moved = false;
  let checked = false;
  let nextCheck = 0;
  const onMoved = (): void => {
    moved = true;
  };

  const reserve = (size: number): void => {
    if (flags.length >= size) return;
    const room = Math.ceil(size * 1.5);
    const grow = <T extends Float32Array | Float64Array>(to: T, from: T): T => {
      to.set(from);
      return to;
    };
    boxes = grow(new Float32Array(room * BOX), boxes);
    locals = grow(new Float64Array(room * LOCAL), locals);
    flags = grow(new Float64Array(room), flags);
  };

  const openBox = (i: number): void => {
    flags[i] = NO_BOX;
    infos[i] = null;
    watchers[i]?.remove();
    watchers[i] = null;
    boxes[i * BOX] = boxes[i * BOX + 2] = -Infinity;
    boxes[i * BOX + 1] = boxes[i * BOX + 3] = Infinity;
  };

  /**
   * The world box of the local bounds. Babylon rejects a mesh by the local ones, and the stored
   * world bounds may be stale (`doNotSyncBoundingInfo`).
   */
  const writeBox = (i: number, info: BoundingInfo, world: Matrix): void => {
    const { minimum: lo, maximum: hi } = info.boundingBox;
    const at = i * LOCAL;
    locals[at] = lo.x;
    locals[at + 1] = lo.y;
    locals[at + 2] = lo.z;
    locals[at + 3] = hi.x;
    locals[at + 4] = hi.y;
    locals[at + 5] = hi.z;
    const m = world.m;
    for (let axis = 0; axis < 2; axis++) {
      const column = axis * 2;
      let min = m[12 + column]!;
      let max = min;
      for (let k = 0; k < 3; k++) {
        const scale = m[k * 4 + column]!;
        const a = scale * locals[at + k]!;
        const b = scale * locals[at + 3 + k]!;
        min += Math.min(a, b);
        max += Math.max(a, b);
      }
      boxes[i * BOX + column] = min - MARGIN_M;
      boxes[i * BOX + column + 1] = max + MARGIN_M;
    }
  };

  const update = (i: number, mesh: AbstractMesh): void => {
    const world = mesh.worldMatrixFromCache;
    // Lines are hit beyond their bounds, and a flattened matrix has no inverse for the ray.
    if (
      !hasFixedBox(mesh) ||
      mesh.alwaysSelectAsActiveMesh ||
      mesh.getClassName() !== 'Mesh' ||
      world.determinant() === 0
    ) {
      openBox(i);
      return;
    }
    const info = mesh.getBoundingInfo();
    flags[i] = world.updateFlag;
    infos[i] = info;
    // Fires when the mesh is frozen anew or thawed.
    watchers[i] ??= mesh.onAfterWorldMatrixUpdateObservable.add(onMoved);
    writeBox(i, info, world);
  };

  const boxIsCurrent = (i: number, mesh: AbstractMesh): boolean => {
    const info = infos[i]!;
    if (mesh.worldMatrixFromCache.updateFlag !== flags[i] || mesh.getBoundingInfo() !== info)
      return false;
    const { minimum: lo, maximum: hi } = info.boundingBox;
    const at = i * LOCAL;
    return (
      lo.x === locals[at] &&
      lo.y === locals[at + 1] &&
      lo.z === locals[at + 2] &&
      hi.x === locals[at + 3] &&
      hi.y === locals[at + 4] &&
      hi.z === locals[at + 5]
    );
  };

  /** Follows `scene.meshes`: Babylon appends new meshes and keeps the order of the others. */
  const syncList = (): void => {
    listChanged = false;
    const now = scene.meshes;
    reserve(now.length);
    let from = 0;
    for (let to = 0; to < now.length; to++) {
      const mesh = now[to]!;
      while (from < count && meshes[from] !== mesh) from++;
      if (from < count) {
        if (from !== to) {
          meshes[to] = mesh;
          infos[to] = infos[from]!;
          watchers[to] = watchers[from]!;
          flags[to] = flags[from]!;
          boxes.copyWithin(to * BOX, from * BOX, from * BOX + BOX);
          locals.copyWithin(to * LOCAL, from * LOCAL, from * LOCAL + LOCAL);
        }
        from++;
      } else {
        meshes[to] = mesh;
        watchers[to] = null;
        openBox(to);
        checked = false;
      }
    }
    // Disposed meshes must not stay reachable from here.
    count = meshes.length = infos.length = watchers.length = now.length;
  };

  const check = (i: number): void => {
    const mesh = meshes[i]!;
    if (!hasFixedBox(mesh) || !boxIsCurrent(i, mesh)) update(i, mesh);
  };

  /**
   * Closes the boxes of meshes that have been frozen and follows the fixed ones: all of them after
   * a signal, otherwise a few at a time, because reading every mesh costs as much as a pick.
   */
  const refresh = (): void => {
    for (let i = 0; i < count; i++) {
      if (flags[i] === NO_BOX) {
        if (hasFixedBox(meshes[i]!)) update(i, meshes[i]!);
      } else if (moved) check(i);
    }
    moved = false;
    for (let n = Math.min(count, CHECKS_PER_TASK); n > 0; n--) {
      nextCheck = nextCheck + 1 < count ? nextCheck + 1 : 0;
      if (flags[nextCheck] !== NO_BOX) check(nextCheck);
    }
  };

  const expire = (): void => {
    checked = false;
  };

  const sync = (): void => {
    const { length } = scene.meshes;
    if (listChanged || length !== count || scene.meshes[length - 1] !== meshes[length - 1])
      syncList();
    if (checked && !moved) return;
    checked = true;
    // Meshes are built and frozen within one task (a frame, an event), so one look per task.
    queueMicrotask(expire);
    refresh();
  };

  scene.onMeshRemovedObservable.add(() => {
    if (listChanged) return;
    listChanged = true;
    // Without a pick to come, let go of an unloaded tile once all of it is gone.
    queueMicrotask(() => {
      if (listChanged) syncList();
    });
  });

  return {
    pick(ray) {
      // With several views Babylon turns camera-facing meshes for every pick.
      if ((scene.activeCameras?.length ?? 0) > 1) return scene.pickWithRay(ray, accepts);
      sync();
      const { x, z } = ray.origin;
      const camera = scene.cameraToUseForPointers || scene.activeCamera;
      let best: PickingInfo | null = null;
      for (let i = 0, at = 0; i < count; i++, at += BOX) {
        if (x < boxes[at]! || x > boxes[at + 1]! || z < boxes[at + 2]! || z > boxes[at + 3]!)
          continue;
        const mesh = meshes[i]!;
        if (!accepts(mesh)) continue;
        if (mesh.hasThinInstances && (mesh as Mesh).thinInstanceEnablePicking)
          return scene.pickWithRay(ray, accepts);
        mesh.computeWorldMatrix(false, camera);
        const hit = ray.intersectsMesh(mesh);
        // The first of two equal hits stays, as in Babylon: it decides between coplanar surfaces.
        if (hit.hit && !(best && hit.distance >= best.distance)) best = hit;
      }
      return best;
    },
  };
}
