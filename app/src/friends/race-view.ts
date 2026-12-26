// 3D checkpoint gate rings and vertical beacon for multiplayer races.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { effectMaterial } from '../drive/effect-mesh';

export interface GateTarget {
  x: number;
  y: number;
  z: number;
  yaw: number;
  radiusM: number;
  isFinish: boolean;
}

export interface RaceView {
  setGates(current: GateTarget | null, next: GateTarget | null): void;
  dispose(): void;
}

const BEACON_HEIGHT = 40;
const FINISH_BEACON_HEIGHT = 54;
const RING_Y = 0.18;
const NEXT_RING_Y = 0.16;
const NEXT_SCALE = 0.85;
const HALO_BASE_Y = 2.6;

export function createRaceView(scene: Scene): RaceView {
  const amberRingMat = makeMat(scene, 'race/amber-ring', '#ffb02e', 0.95);
  const amberBeaconMat = makeMat(scene, 'race/amber-beacon', '#ffb02e', 0.22);
  const finishRingMat = makeMat(scene, 'race/finish-ring', '#34d399', 0.98);
  const finishBeaconMat = makeMat(scene, 'race/finish-beacon', '#22c55e', 0.32);
  const nextRingMat = makeMat(scene, 'race/next-ring', '#38bdf8', 0.42);
  const materials = [amberRingMat, amberBeaconMat, finishRingMat, finishBeaconMat, nextRingMat];

  const currentRoot = new TransformNode('race/current', scene);
  currentRoot.setEnabled(false);

  const currentRing = CreateTorus(
    'race/current-ring',
    { diameter: 2, thickness: 0.085, tessellation: 36 },
    scene,
  );
  currentRing.parent = currentRoot;
  currentRing.position.y = RING_Y;
  currentRing.material = amberRingMat;
  currentRing.isPickable = false;

  const currentBeacon = CreateCylinder(
    'race/current-beacon',
    { diameter: 1.92, height: BEACON_HEIGHT, tessellation: 24, cap: 0 },
    scene,
  );
  currentBeacon.parent = currentRoot;
  currentBeacon.position.y = BEACON_HEIGHT / 2;
  currentBeacon.material = amberBeaconMat;
  currentBeacon.isPickable = false;

  const finishHalo = CreateTorus(
    'race/finish-halo',
    { diameter: 2, thickness: 0.07, tessellation: 36 },
    scene,
  );
  finishHalo.parent = currentRoot;
  finishHalo.position.y = HALO_BASE_Y;
  finishHalo.material = finishRingMat;
  finishHalo.isPickable = false;
  finishHalo.setEnabled(false);

  const nextRoot = new TransformNode('race/next', scene);
  nextRoot.setEnabled(false);

  const nextRing = CreateTorus(
    'race/next-ring',
    { diameter: 2, thickness: 0.06, tessellation: 32 },
    scene,
  );
  nextRing.parent = nextRoot;
  nextRing.position.y = NEXT_RING_Y;
  nextRing.material = nextRingMat;
  nextRing.isPickable = false;

  let disposed = false;
  let finishActive = false;
  let phase = 0;

  const observer = scene.onBeforeRenderObservable.add(() => {
    if (!currentRoot.isEnabled()) return;
    const dt = Math.min(scene.getEngine().getDeltaTime() / 1000, 0.1);
    phase += dt * (finishActive ? 3.8 : 2.6);
    const wave = 0.5 + 0.5 * Math.sin(phase);
    if (finishActive) {
      finishBeaconMat.alpha = 0.24 + wave * 0.18;
      finishHalo.position.y = HALO_BASE_Y + wave * 0.65;
    } else {
      amberBeaconMat.alpha = 0.16 + wave * 0.12;
    }
  });

  return {
    setGates(current, next) {
      if (disposed) return;

      if (current) {
        const radius = Math.max(1, current.radiusM);
        currentRoot.position.set(current.x, current.y, current.z);
        currentRoot.rotation.y = current.yaw;
        currentRoot.scaling.set(radius, 1, radius);
        if (current.isFinish !== finishActive) {
          finishActive = current.isFinish;
          currentRing.material = finishActive ? finishRingMat : amberRingMat;
          currentBeacon.material = finishActive ? finishBeaconMat : amberBeaconMat;
          const heightScale = finishActive ? FINISH_BEACON_HEIGHT / BEACON_HEIGHT : 1;
          currentBeacon.scaling.y = heightScale;
          currentBeacon.position.y = (BEACON_HEIGHT * heightScale) / 2;
          finishHalo.setEnabled(finishActive);
        }
        if (!currentRoot.isEnabled()) currentRoot.setEnabled(true);
      } else if (currentRoot.isEnabled()) {
        currentRoot.setEnabled(false);
      }

      if (next) {
        const radius = Math.max(1, next.radiusM) * NEXT_SCALE;
        nextRoot.position.set(next.x, next.y, next.z);
        nextRoot.rotation.y = next.yaw;
        nextRoot.scaling.set(radius, 1, radius);
        if (!nextRoot.isEnabled()) nextRoot.setEnabled(true);
      } else if (nextRoot.isEnabled()) {
        nextRoot.setEnabled(false);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.onBeforeRenderObservable.remove(observer);
      currentRing.dispose();
      currentBeacon.dispose();
      finishHalo.dispose();
      nextRing.dispose();
      currentRoot.dispose(false, false);
      nextRoot.dispose(false, false);
      for (const material of materials) material.dispose();
    },
  };
}

function makeMat(scene: Scene, name: string, hex: string, alpha: number): StandardMaterial {
  const material = effectMaterial(scene, name, Color3.FromHexString(hex));
  material.alpha = alpha;
  return material;
}
