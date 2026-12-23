import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { PlayerState } from '../game/state';
import { forwardFromYawPitch, yawPitchFromForward } from './pose';
import { interpolate, interpolateAngle } from '../game/loop';
import {
  FULL_SWING_SPEED,
  PHASE_PER_METRE,
  WALK_SWING,
  buildHumanoid,
  type Humanoid,
} from '../render/avatars/avatar';
import { appearanceFromIndices, type AppearanceIndices } from '../render/avatars/appearance';
import { playerBodyVariant } from '../render/avatars/people-bodies';
import { createCameraShake } from './shake';
import { createTrafficView, type NearbyCars } from './traffic-view';
import { createKnockdown, fallPose, placeBody, type FallDirection } from './player-knockdown';

const EYE_M = 1.5,
  BODY_HEIGHT_M = 1.6,
  BACK_M = 3,
  UP_M = 1,
  HIT_MARGIN_M = 0.2,
  /** Share of the eye height the first-person view loses when the player lies down. */
  FP_FALL_DROP = 0.65,
  /** Longest step of the knockdown clock, s: the app clamps its frames the same way. */
  MAX_KNOCKDOWN_STEP_S = 0.1,
  /** Outer views of a car knockdown: height above the feet and offsets from the lying body. */
  DOWN_VIEW_UP_M = 4.4,
  DOWN_VIEW_AHEAD_M = 1.6,
  DOWN_VIEW_SIDE_M = 1.8,
  /** Shortest time of the move up to that view, s. */
  DOWN_VIEW_IN_S = 0.5,
  /** Height above the feet the overhead view looks at and is collision-tested from, m. */
  DOWN_VIEW_AIM_M = 0.4,
  /** Height above the feet kept in sight past traffic while standing, m. */
  SIGHT_UP_M = 1,
  FOV = (70 * Math.PI) / 180;

export type PlayerCameraMode = 'first' | 'third' | 'orbit';

const NEXT_MODE: Record<PlayerCameraMode, PlayerCameraMode> = {
  first: 'third',
  third: 'orbit',
  orbit: 'first',
};

export function thirdPersonBackFromYaw(yaw: number): [number, number, number] {
  return [Math.sin(yaw), 0, Math.cos(yaw)];
}

/** Camera position along the segment, stopped `HIT_MARGIN_M` before the first pickable hit. */
function clearOfObstacles(scene: Scene, target: Vector3, desired: Vector3): Vector3 {
  const offset = desired.subtract(target);
  const length = offset.length();
  if (length < 1e-6) return target;
  const direction = offset.scale(1 / length);
  const ray = new Ray(target, direction, length);
  const hit = scene.pickWithRay(ray, mesh => mesh.isPickable && mesh.isEnabled());
  if (!hit?.hit) return desired;
  // A hit closer than the margin must not push the camera behind the pivot.
  const distance = Math.min(length, Math.max(0, hit.distance - HIT_MARGIN_M));
  return target.add(direction.scale(distance));
}

export function createPlayerCamera(scene: Scene) {
  const camera = new UniversalCamera('player', Vector3.Zero(), scene);
  camera.inputs.clear();
  camera.fov = FOV;
  // Otherwise Babylon refreshes the up axis only when the roll changes, and the last shake
  // frame leaves it tilted by whatever pitch and heading the view had then.
  camera.updateUpVectorFromRotation = true;
  camera.minZ = 0.1;
  camera.maxZ = 200;
  scene.activeCamera = camera;
  let mode: PlayerCameraMode = 'first';
  let viewYaw = 0;
  let viewPitch = 0;
  let bodyHeight = BODY_HEIGHT_M;
  let eyeHeight = EYE_M;
  let look: AppearanceIndices = { shirt: 0, pants: 0, skin: 0, hair: 0 };
  let bodyId = '';
  let body: Humanoid = buildHumanoid(
    scene,
    'player-body',
    bodyHeight,
    appearanceFromIndices(look),
    look.hair,
    playerBodyVariant(bodyId),
  );
  body.setVisible(false);
  // Walk-cycle state of the own body, same distance-driven model as remotes.
  let lastX = 0;
  let lastZ = 0;
  let lastSeenAt = performance.now();
  let phase = 0;
  let swing = 0;
  const shake = createCameraShake();
  const knockdown = createKnockdown();
  const feet = { x: 0, y: 0, z: 0 };
  let bodyYaw = 0;
  /** Only a car knockdown is watched from above; 0 normal view .. 1 overhead. */
  let overhead = false;
  let overheadBlend = 0;
  const trafficView = createTrafficView();
  let nearbyCars: NearbyCars | null = null;
  const sight = new Vector3();
  /** Shared rebuild: new look or new shape, same pose. */
  const rebuildBody = (): void => {
    const position = body.root.position.clone();
    const rotation = body.root.rotation.clone();
    body.dispose();
    body = buildHumanoid(
      scene,
      'player-body',
      bodyHeight,
      appearanceFromIndices(look),
      look.hair,
      playerBodyVariant(bodyId),
    );
    body.root.position.copyFrom(position);
    body.root.rotation.copyFrom(rotation);
    body.setVisible(mode !== 'first');
  };
  const update = (
    a: PlayerState,
    b: PlayerState,
    alpha: number,
    pitch: number,
    lookYaw?: number,
  ): void => {
    const x = interpolate(a.x, b.x, alpha),
      y = interpolate(a.y, b.y, alpha),
      z = interpolate(a.z, b.z, alpha);
    // The heading glides too: a raw tick-rate yaw made the car and its camera step at 30 Hz.
    const yaw = interpolateAngle(a.yaw, b.yaw, alpha);
    const target = new Vector3(x, y + eyeHeight, z);
    body.setVisible(mode !== 'first');
    // Distance-driven walk cycle like remote avatars; hidden in first person.
    const now = performance.now();
    const dt = Math.max(0, (now - lastSeenAt) / 1000);
    const distance = Math.hypot(x - lastX, z - lastZ);
    lastX = x;
    lastZ = z;
    lastSeenAt = now;
    const fallen = knockdown.step(Math.min(MAX_KNOCKDOWN_STEP_S, dt));
    feet.x = x;
    feet.y = y;
    feet.z = z;
    bodyYaw = yaw;
    const pose = fallPose(yaw, knockdown.direction, fallen);
    placeBody(body.root, feet, bodyHeight, pose.yaw, fallen, pose.backward);
    const want = Math.min(1, (dt > 0 ? distance / dt : 0) / FULL_SWING_SPEED) * WALK_SWING;
    phase += distance * PHASE_PER_METRE;
    swing += (want - swing) * Math.min(1, dt * 12);
    body.pose({ phase, swing, time: now / 1000 });
    // Aim yaw of this frame: third person follows the body, orbit follows the look.
    const orbit = mode === 'orbit';
    const aimYaw = orbit ? (lookYaw ?? yaw) : yaw;

    const f = forwardFromYawPitch(aimYaw, pitch);
    const forward = new Vector3(f[0], f[1], f[2]);
    let desired = target;
    let aim = target.add(forward);
    if (mode === 'third') {
      const back = thirdPersonBackFromYaw(yaw);
      desired = target
        .add(new Vector3(back[0], back[1], back[2]).scale(BACK_M))
        .add(new Vector3(0, UP_M, 0));
      aim = target.add(forward.scale(BACK_M));
    } else if (orbit) {
      desired = target.subtract(forward.scale(BACK_M));
      aim = target;
    }
    // Only the first-person eye goes down with the body; outer views keep their composition.
    if (mode === 'first' && fallen > 0) {
      const drop = fallen * eyeHeight * FP_FALL_DROP;
      desired.y -= drop;
      aim.y -= drop;
    }
    let pos = mode === 'first' ? desired : clearOfObstacles(scene, target, desired);
    // A collapsed orbit has no target segment. Keep a unit look direction so
    // Babylon updates orientation instead of retaining the previous frame's view.
    if (orbit && aim.subtract(pos).lengthSquared() < 1e-12) aim = pos.add(forward);
    // The reported aim stays the player's own, also while the view is overhead.
    const look = aim.subtract(pos);
    ({ yaw: viewYaw, pitch: viewPitch } = yawPitchFromForward([look.x, look.y, look.z]));
    overheadBlend = overhead ? Math.min(fallen, overheadBlend + dt / DOWN_VIEW_IN_S) : 0;
    if (mode !== 'first' && overheadBlend > 0) {
      // Over the body on the side it fell to: the car that hit it stays behind the soles.
      const way = knockdown.direction ?? { x: -Math.sin(yaw), z: -Math.cos(yaw) };
      const middle = new Vector3(
        x + (way.x * bodyHeight) / 2,
        y + DOWN_VIEW_AIM_M,
        z + (way.z * bodyHeight) / 2,
      );
      // Sideways towards wherever the view already is, so it does not swing across.
      const side = (pos.z - middle.z) * way.x - (pos.x - middle.x) * way.z < 0 ? -1 : 1;
      const high = new Vector3(
        middle.x + way.x * DOWN_VIEW_AHEAD_M - way.z * side * DOWN_VIEW_SIDE_M,
        y + DOWN_VIEW_UP_M,
        middle.z + way.z * DOWN_VIEW_AHEAD_M + way.x * side * DOWN_VIEW_SIDE_M,
      );
      pos = Vector3.Lerp(pos, clearOfObstacles(scene, middle, high), overheadBlend);
      aim = Vector3.Lerp(aim, middle, overheadBlend);
    }
    if (nearbyCars && mode !== 'first') {
      // The body's middle: on the feet while standing, along the fall once lying.
      const way = knockdown.direction ?? { x: -Math.sin(yaw), z: -Math.cos(yaw) };
      const reach = (fallen * bodyHeight) / 2;
      sight.set(
        x + way.x * reach,
        y + SIGHT_UP_M + (DOWN_VIEW_AIM_M - SIGHT_UP_M) * fallen,
        z + way.z * reach,
      );
      if (trafficView.apply(nearbyCars, sight, y, dt, pos, aim))
        pos = clearOfObstacles(scene, sight, pos);
    } else trafficView.reset();
    camera.position.copyFrom(pos);
    camera.setTarget(aim);
    // Juice is applied after the aim is recorded: get() stays the true aim, only the view shakes.
    const fx = shake.step(dt);
    camera.rotation.x -= fx.pitch;
    camera.rotation.y += fx.yaw;
    camera.rotation.z += fx.roll;
  };
  return {
    camera,
    get firstPerson() {
      return mode === 'first';
    },
    get mode() {
      return mode;
    },
    toggle() {
      mode = NEXT_MODE[mode];
    },
    setMode(next: PlayerCameraMode) {
      mode = next;
    },
    /** Hides the own body while an external camera (the city drive) owns the frame. */
    setBodyVisible(visible: boolean) {
      body.setVisible(visible && mode !== 'first');
    },
    setHeight(height: number) {
      bodyHeight = height;
      eyeHeight = Math.min(EYE_M, height - 0.1);
      rebuildBody();
    },
    /** Applies the editor look to the own body at once (third/orbit view). */
    setAppearance(next: AppearanceIndices) {
      look = { ...next };
      rebuildBody();
    },
    /** Stable player identity used to derive the deterministic body variant. */
    setBodyId(next: string) {
      if (bodyId === next) return;
      bodyId = next;
      rebuildBody();
    },
    get: () => ({
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      yaw: viewYaw,
      pitch: viewPitch,
    }),
    update,
    /** Cars the third and orbit views must see past. */
    setNearbyCars(source: NearbyCars | null) {
      nearbyCars = source;
    },
    /** A short nudge of the view when the local player is hit (trauma 0..1, upward kick in radians). */
    jolt(trauma: number, kickRad: number) {
      shake.addTrauma(trauma);
      shake.kick(kickRad);
    },
    /**
     * The own avatar topples (on foot only) along `direction`, forward without one; a `train`
     * hit lasts until `standUp`.
     */
    knockDown(kind: 'car' | 'train', direction?: FallDirection) {
      knockdown.knockDown(kind, direction);
      overhead = kind === 'car';
    },
    standUp() {
      knockdown.standUp();
      if (body.root.rotation.x !== 0) {
        placeBody(body.root, feet, bodyHeight, bodyYaw, 0);
      }
    },
    dispose() {
      camera.dispose();
      body.dispose();
    },
  };
}
