// The school's doors swing open as the walker comes near and close behind; locked ones stay shut.
// Only the look: bell-world keeps open doorways out of the colliders and locked ones in them.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

export interface SchoolDoor {
  id: string;
  axis: 'x' | 'z';
  at: number;
  a0: number;
  a1: number;
  y: number;
  locked: boolean;
  openAngle: number;
  node: string;
}

const OPEN_WITHIN_M = 2.4;
const SWING_PER_S = 2.5;

export interface SchoolDoors {
  /** `local` is the walker in school metres, or null when nobody is inside. */
  update(local: { x: number; y: number; z: number } | null, dt: number): void;
}

export function createSchoolDoors(
  doors: readonly SchoolDoor[],
  nodes: readonly TransformNode[],
): SchoolDoors {
  const byName = new Map(nodes.map(node => [node.name, node]));
  const leaves = doors.flatMap(door => {
    const node = byName.get(door.node);
    if (!node || door.locked) return [];
    const closed = (node.rotationQuaternion ?? Quaternion.Identity()).clone();
    node.rotationQuaternion = closed.clone();
    const middle = (door.a0 + door.a1) / 2;
    const x = door.axis === 'z' ? door.at : middle;
    const z = door.axis === 'z' ? middle : door.at;
    return [{ node, closed, x, y: door.y, z, angle: door.openAngle, open: 0 }];
  });
  return {
    update(local, dt) {
      for (const leaf of leaves) {
        const near =
          local !== null &&
          Math.abs(local.y - leaf.y) < 1.5 &&
          Math.hypot(local.x - leaf.x, local.z - leaf.z) < OPEN_WITHIN_M;
        const target = near ? 1 : 0;
        if (leaf.open === target) continue;
        const step = SWING_PER_S * dt;
        leaf.open = near ? Math.min(1, leaf.open + step) : Math.max(0, leaf.open - step);
        Quaternion.RotationAxis(Vector3.Up(), leaf.angle * leaf.open).multiplyToRef(
          leaf.closed,
          leaf.node.rotationQuaternion!,
        );
      }
    },
  };
}
