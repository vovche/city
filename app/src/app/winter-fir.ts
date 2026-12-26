// Stands the decorated fir before «Кнєжа» while it is winter.
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { boxFromPose, type CityCollision } from '../drive/city-collision';
import { createFirMesh } from '../season/fir-mesh';
import { seasonNow } from '../season/state';
import { DOOR_U, toWorld } from '../site/cinema/plan';
import type { Session } from './session';

/** Before the cinema, clear of its billboards: plan u, v (the street lies towards -v). */
const AT = toWorld(DOOR_U, -13);
const DRAW_M = 600;
/** No other runtime collider uses numbers this high. */
const SOLID_ID = 900_001;
const TRUNK_M = 0.9;

export function createWinterFir(s: Session, collision: CityCollision): void {
  let mesh: TransformNode | null = null;
  let solid = false;
  const watch = s.scene.onBeforeRenderObservable.add(() => {
    const winter = seasonNow.winter;
    if (winter !== solid) {
      solid = winter;
      if (winter) collision.setSolid(SOLID_ID, boxFromPose(AT.x, AT.z, 0, TRUNK_M, TRUNK_M));
      else collision.removeSolid(SOLID_ID);
    }
    const eye = s.scene.activeCamera?.globalPosition;
    const near = winter && !!eye && Math.hypot(eye.x - AT.x, eye.z - AT.z) < DRAW_M;
    if (near && !mesh) {
      mesh = createFirMesh(s.scene);
      mesh.position.set(AT.x, collision.walkHeight(AT.x, AT.z), AT.z);
    }
    mesh?.setEnabled(near);
  });
  s.onDispose(() => {
    s.scene.onBeforeRenderObservable.remove(watch);
    collision.removeSolid(SOLID_ID);
    mesh?.dispose(false, true);
  });
}
