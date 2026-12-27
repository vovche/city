import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { CARRIER as size, type Carrier } from '../../army/carrier';
import { BusDetails } from '../bus-details';
import { detailedMesh, sharedPart } from '../bus-parts';
import { groundShades } from '../light/page-light-state';
import { carrierShell } from './carrier-shell';
import { carrierFace, carrierTail } from './carrier-face';
import { carrierRoof, carrierShield, carrierBarrel } from './carrier-roof';
import { carrierWheel } from './carrier-wheel';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { fieldMaterial } from './field-material';
import { sides } from './paint';

const KICK_S = 0.287;

export function carrierBody() {
  const b = new BusDetails();
  carrierShell(b);
  carrierFace(b);
  carrierTail(b);
  carrierRoof(b);
  return b.data();
}

export function createCarrier(scene: Scene, details = true) {
  const part = (name: string, make: typeof carrierBody, variant = 'field') =>
    sharedPart(scene, 'army/' + name, variant, () => {
      const mesh = detailedMesh(scene, 'army/' + name, make());
      mesh.material = fieldMaterial(scene);
      return mesh;
    });
  const hull = part('carrier', carrierBody);
  groundShades(scene)?.follow(hull, size);
  const shield = part('shield', carrierShield);
  shield.parent = hull;
  shield.position.y = size.mountY;
  const barrel = part('mount', carrierBarrel);
  barrel.parent = shield;
  const muzzle = new Vector3(0, 0, -size.muzzle);
  const wheels: { mesh: Mesh; side: number; front: boolean }[] = [];
  for (const s of sides)
    for (const e of sides) {
      const mesh = part('tyre', () => carrierWheel(details), details ? 'tread' : 'plain');
      mesh.parent = hull;
      mesh.position.set(size.track * s, size.radius, size.axle * e);
      wheels.push({ mesh, side: s, front: e < 0 });
    }
  let kickS = 0;
  return {
    recoil() {
      kickS = KICK_S;
    },
    muzzle: () => Vector3.TransformCoordinates(muzzle, barrel.computeWorldMatrix(true)),
    hide: () => hull.setEnabled(false),
    update(dt: number, t: Carrier, animate: boolean) {
      hull.setEnabled(true);
      kickS = Math.max(0, kickS - dt);
      const kick = kickS / KICK_S;
      hull.position.set(t.x, t.y, t.z);
      const pitch = t.pitch - t.braking * 0.021,
        roll = t.roll + t.lean;
      hull.rotation.set(pitch, t.yaw, roll);
      const turn = t.bearing - t.yaw;
      shield.rotation.y = turn;
      barrel.rotation.x =
        t.elevation - pitch * Math.cos(turn) + roll * Math.sin(turn) + 0.028 * kick;
      barrel.position.z = 0.087 * kick * kick;
      for (const { mesh, front, side } of wheels) {
        const travel = side > 0 ? t.rightM : t.leftM;
        mesh.rotation.set(
          animate ? (-side * travel) / size.radius : 0,
          (side < 0 ? Math.PI : 0) + (front ? t.steer : 0),
          0,
        );
        mesh.position.y =
          size.radius -
          t.lean * side * size.track +
          (front ? 1 : -1) * t.braking * 0.021 * size.axle;
      }
    },
    dispose: () => hull.dispose(),
  };
}
