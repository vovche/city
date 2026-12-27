// Cars that are a mesh of their own: the ones the player drives and leaves. They share the shader
// and the ground marks of the instanced cars; here their paint, lamps, dents and motion are set.
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { lacquerOf } from '../traffic/car-batch';
import type { CarModelSpec } from '../traffic/car-catalog';
import type { CarKind } from '../traffic/car-model';
import { DENT_ATTRIBUTE, LOOK_ATTRIBUTE, packLamps, packPaint } from '../traffic/car-instances';
import { LEAN_ATTRIBUTE } from '../traffic/car-paint-plugin';
import { carRenderer, type CarBody } from '../traffic/car-renderer';
import { createCarMotion, type CarMotion } from './car-motion';

export interface CarBodySize {
  kind: CarKind;
  role?: CarModelSpec['role'];
  paint?: CarModelSpec['paint'];
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  wheelbase: number;
}

/** Whole damage of a car, 0…1, and its last blow in car axes, m. */
export interface CarDamage {
  amount: number;
  x: number;
  z: number;
}

export interface CarBodies {
  /** Makes a mesh of the car shader a car of its own. */
  /** `model`: of the car library, or `hero/<kind>`. */
  adopt(mesh: Mesh, size: CarBodySize, paint: number, model: string): void;
  /** Places a car (y = ground contact); wheels, lamps and springs follow from the way it moved. */
  setPose(
    mesh: Mesh,
    x: number,
    y: number,
    z: number,
    yaw: number,
    wheels?: number,
    elapsedS?: number,
  ): void;
  /** `amount` 0…1 is the whole damage, (localX, localZ) the last blow in car axes. */
  setDamage(mesh: Mesh, amount: number, localX: number, localZ: number): void;
  /** What `setDamage` was told last; null for a mesh that is no car of its own. */
  getDamage(mesh: Mesh): CarDamage | null;
  /** Swing in radians, negative for rear right. Only the pages of the town draw it. */
  setDoor(mesh: Mesh, angle: number): void;
  /** Lamps after dusk: on while somebody drives, off in a car left at the kerb. */
  setLights(mesh: Mesh, on: boolean): void;
  dispose(): void;
}

interface Rig {
  body: CarBody;
  motion: CarMotion;
  lean: Float32Array;
}

const VECTOR_FLOATS = 4;
/** The lean of a body has room for one more number: the angle of its door. */
const DOOR_AT = 3;

export function createCarBodies(scene: Scene): CarBodies {
  const rigs = new Map<Mesh, Rig>();
  /** The renderer has the geometry; the meshes are only places in the world. */
  let hollow = false;

  const showLook = (mesh: Mesh, { motion, lean, body }: Rig): void => {
    const { spin, steer, pitch, roll, heave, brake } = motion.state;
    const { look } = body;
    look[1] = spin;
    look[2] = steer;
    look[3] = packLamps(body.lights, brake, 0);
    lean[0] = pitch;
    lean[1] = roll;
    lean[2] = heave;
    if (hollow && body.flatTyres) {
      const mask = body.flatTyres;
      const front = (mask & 1) + ((mask >> 1) & 1);
      const rear = ((mask >> 2) & 1) + ((mask >> 3) & 1);
      const right = (mask & 1) + ((mask >> 2) & 1);
      lean[2] -= (front + rear) * 0.011;
      lean[1] += (front + rear - 2 * right) * 0.012;
      lean[0] += (front - rear) * 0.007;
    }
    if (hollow) return;
    mesh.thinInstanceBufferUpdated(LOOK_ATTRIBUTE);
    mesh.thinInstanceBufferUpdated(LEAN_ATTRIBUTE);
  };

  return {
    adopt(mesh, size, paint, model) {
      const look = new Float32Array([
        packPaint(lacquerOf(paint, size.role, size.paint)),
        0,
        0,
        packLamps(true, 0, 0),
      ]);
      const dent = new Float32Array([0, 0, 0, paint + 1]);
      const renderer = carRenderer(scene);
      hollow = renderer.hollowBodies === true;
      const lean = new Float32Array(VECTOR_FLOATS);
      const body: CarBody = { mesh, size, look, dent, lean, lights: true, model };
      const rig: Rig = { body, motion: createCarMotion(size.wheelRadius, size.wheelbase), lean };
      if (!hollow) {
        mesh.thinInstanceEnablePicking = false;
        const matrix = Float32Array.from(Matrix.IdentityReadOnly.m);
        mesh.thinInstanceSetBuffer('matrix', matrix, 16, true);
        mesh.thinInstanceSetBuffer(LOOK_ATTRIBUTE, look, VECTOR_FLOATS, false);
        mesh.thinInstanceSetBuffer(DENT_ATTRIBUTE, dent, VECTOR_FLOATS, false);
        mesh.thinInstanceSetBuffer(LEAN_ATTRIBUTE, lean, VECTOR_FLOATS, false);
      }
      rigs.set(mesh, rig);
      renderer.addBody(body);
      mesh.onDisposeObservable.addOnce(() => {
        rigs.delete(mesh);
        renderer.removeBody(body);
      });
    },
    setPose(mesh, x, y, z, yaw, wheels, elapsedS) {
      mesh.position.set(x, y, z);
      mesh.rotation.x = 0;
      mesh.rotation.z = 0;
      mesh.rotation.y = yaw;
      // The driver and eye read the pose before scene.render increments
      // the render ID. Invalidate the previous pass without a matrix rebuild
      // for an unseen mesh.
      if (hollow) mesh.markAsDirty();
      const rig = rigs.get(mesh);
      if (!rig) return;
      rig.motion.step(x, z, yaw, elapsedS ?? scene.getEngine().getDeltaTime() / 1000, wheels);
      showLook(mesh, rig);
    },
    setDamage(mesh, amount, localX, localZ) {
      const rig = rigs.get(mesh);
      if (!rig) return;
      const { dent } = rig.body;
      dent[0] = localX;
      dent[1] = localZ;
      dent[2] = Math.min(1, Math.max(0, amount));
      if (!hollow) mesh.thinInstanceBufferUpdated(DENT_ATTRIBUTE);
    },
    getDamage(mesh) {
      const dent = rigs.get(mesh)?.body.dent;
      return dent ? { amount: dent[2]!, x: dent[0]!, z: dent[1]! } : null;
    },
    setDoor(mesh, angle) {
      const rig = rigs.get(mesh);
      if (rig) rig.lean[DOOR_AT] = angle;
    },
    setLights(mesh, on) {
      const rig = rigs.get(mesh);
      if (!rig) return;
      rig.body.lights = on;
      showLook(mesh, rig);
    },
    dispose() {
      for (const mesh of [...rigs.keys()]) mesh.dispose(false, false);
    },
  };
}
