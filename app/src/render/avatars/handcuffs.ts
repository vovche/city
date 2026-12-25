// Toy handcuffs: the arms of a posed body go behind the back, two rings and a chain at the wrists.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import type { Scene } from '@babylonjs/core/scene';
import { ANCHOR_BASE } from './crowd-format';
import { BONE_FLOATS, type CrowdPose } from './crowd-pose';

/** Directions of upper arm and forearm; x grows outwards from the body. */
const UPPER: [number, number, number] = [0.12, -0.96, -0.25];
const LOWER: [number, number, number] = [-0.5, -0.55, -0.6];
const RING_M = 0.1;
/** The part of the name that the indoor view lets through (site/indoor/view.ts). */
const NAME = 'ped-crowd-player-cuffs';

export function holdUp(pose: CrowdPose): void {
  for (const arm of pose.arms) {
    arm.weight = 1;
    arm.upper = [0.55, 0.83, 0];
    arm.lower = [-0.1, 0.99, 0.1];
  }
}

export function holdBehind(pose: CrowdPose): void {
  for (const arm of pose.arms) {
    arm.weight = 1;
    arm.upper = [...UPPER];
    arm.lower = [...LOWER];
  }
}

export interface Handcuffs {
  /** Puts them at the hands of the body posed in `rows`. */
  place(rows: Float32Array, shown: boolean): void;
  dispose(): void;
}

export function createHandcuffs(scene: Scene): Handcuffs {
  const steel = new StandardMaterial(NAME, scene);
  steel.diffuseColor = new Color3(0.75, 0.78, 0.82);
  steel.emissiveColor = new Color3(0.35, 0.37, 0.4);
  const rings = [0, 1].map(() =>
    CreateTorus(NAME, { diameter: RING_M, thickness: 0.028, tessellation: 14 }, scene),
  );
  const chain = CreateBox(NAME, { width: 0.02, height: 0.02, depth: 1 }, scene);
  const meshes = [...rings, chain];
  for (const mesh of meshes) {
    mesh.material = steel;
    mesh.isPickable = false;
  }
  return {
    place(rows, shown) {
      for (const mesh of meshes) mesh.setEnabled(shown);
      if (!shown) return;
      const [a, b] = [0, 1].map(hand => {
        const at = (ANCHOR_BASE + hand) * BONE_FLOATS + 4;
        return new Vector3(rows[at], rows[at + 1]! + 0.05, rows[at + 2]);
      }) as [Vector3, Vector3];
      rings[0]!.position.copyFrom(a);
      rings[1]!.position.copyFrom(b);
      Vector3.LerpToRef(a, b, 0.5, chain.position);
      chain.scaling.z = Vector3.Distance(a, b);
      chain.lookAt(b);
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      steel.dispose();
    },
  };
}
