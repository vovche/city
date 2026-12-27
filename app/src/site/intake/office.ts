// A temporary interior. Coordinates are local to the encounter, so the street pose can
// remain the save position and the player never needs to stream a different part of town.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { PlayerState } from '../../game/state';
import type { Decision, IntakeStep } from '../../inspection/intake';
import { createMaterials } from '../cathedral/materials';
import { type InsideView, lookInside } from '../indoor/view';
import { createBodyLight } from '../police/body-light';
import { createFigures } from '../police/figures';
import type { WalkSite } from '../walk-site';
import { paintOffice, sheet } from './finishes';
import { buildRoom } from './room';

const VISITOR = { u: -0.31, v: 0.83 };
const STAFF = [
  { officer: true, inspector: true, seed: 103 },
  { officer: true, inspector: true, seed: 134 },
  { officer: true, woman: true, seed: 156 },
];

export async function office(
  scene: Scene,
  street: PlayerState,
  night: boolean,
  cancelled: () => boolean,
) {
  const pos = new Vector3(street.x - VISITOR.u, street.y, street.z + VISITOR.v);
  const image = await sheet();
  if (cancelled() || scene.isDisposed) return null;
  const figures = await createFigures(scene, STAFF, {
    name: 'intake',
    toWorld: (u, v) => ({ x: pos.x + u, z: pos.z - v }),
    yawOf: (du, dv) => Math.atan2(-du, dv),
  });
  if (cancelled() || scene.isDisposed) {
    figures.dispose();
    return null;
  }
  for (const mesh of figures.meshes) mesh.setEnabled(false);
  const clerk = figures.list[0]!,
    escort = figures.list[1]!,
    police = figures.list[2]!;
  clerk.u = -0.18;
  clerk.v = 2.776;
  clerk.face(-0.13, -1.92);
  escort.u = -1.652;
  escort.v = 1.316;
  escort.face(1.34, -0.482);
  police.u = 2.947;
  police.v = 5.1;
  police.face(-1, 0);

  const texture = paintOffice(scene, image);
  const room = buildRoom(scene, night);
  room.setEnabled(false);
  room.position.copyFrom(pos);
  room.isPickable = false;
  const materials = createMaterials(scene, texture);
  room.material = materials.surface;
  const bodies = createBodyLight(scene, () => night);
  const visitor = { ...street, yaw: 0, vy: 0, grounded: true, buttons: 0 };
  const eye = new Vector3(),
    aim = new Vector3();
  const view = { eye, aim };
  const localEye = new Vector3();
  let inside: InsideView | null = null;
  function leave() {
    inside?.restore();
    inside = null;
    bodies.restore();
    return street;
  }
  function dispose() {
    leave();
    figures.dispose();
    room.dispose();
    materials.dispose();
    texture.dispose();
  }
  const site: WalkSite = {
    calm: true,
    get: () => visitor,
    tryEnter: () => false,
    step: () => visitor,
    exit: () => null,
    leave,
    streetPose: () => street,
    update() {},
    dispose,
  };
  if (
    !(await materials.surface.forceCompilationAsync(room).then(
      () => true,
      () => false,
    )) ||
    cancelled() ||
    scene.isDisposed
  ) {
    dispose();
    return null;
  }
  let pan = 0;
  let time = 0;
  function step(phase: IntakeStep, decision: Decision | null, dt: number) {
    time += dt;
    inside ??= lookInside(scene, [room, ...figures.meshes], [0.1, 0.09, 0.08]);
    bodies.apply();
    clerk.clip =
      phase === 'statement'
        ? time < 1.6
          ? 'talk'
          : 'think'
        : phase === 'call'
          ? 'come_here'
          : decision === 'draft'
            ? 'point'
            : 'nod_yes';
    escort.clip = time < 1.6 ? 'point' : null;
    const called = decision === 'fine';
    if (called) {
      // Stay in the corridor until clear of the door frame.
      if (police.u > 1.99 && police.v > 4.65) police.walk(1.915, 4.76, dt, 1.52);
      else if (police.walk(1.37, 2.532, dt, 1.39)) {
        police.face(-1.68, -1.7);
        police.clip = 'talk';
      }
    }
    figures.frame(dt, pos.y);
    const engine = scene.getEngine();
    const narrow = Math.max(
      0,
      Math.min(1, (1.25 - engine.getRenderWidth() / engine.getRenderHeight()) / 0.8),
    );
    pan += (Number(called) - pan) * (1 - Math.exp(-dt * 1.65));
    const drift = Math.min(1, time / 6);
    localEye.set(
      1.39 + 0.22 * drift - 0.67 * narrow - 0.95 * pan,
      1.68 - 0.14 * drift + 0.28 * narrow,
      0.013 + 0.3 * drift + 1.23 * narrow,
    );
    eye.copyFrom(localEye).addInPlace(pos);
    aim.set(-0.31 + 0.57 * pan, 1.265 + 0.1 * narrow, -2.16).addInPlace(pos);
    materials.update(localEye, time);
    return view;
  }
  return { site, step, dispose };
}
