import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { createCameraArm, clearOfObstacles } from './camera-arm';
import { Vector3, type Quaternion } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { PlayerState } from '../game/state';
import { forwardFromYawPitch, yawPitchFromForward } from './pose';
import { interpolate, interpolateAngle } from '../game/loop';
import { createPlayerFigure } from '../render/avatars/player-figure';
import type { PlayerLook } from '../render/avatars/player-look';
import { createCameraShake } from './shake';
import { createTrafficView, type NearbyCars } from './traffic-view';
import { createKnockdown, placeBody, type FallDirection, type FallKind } from './player-knockdown';
import { createThrownBody, type Place } from './thrown-body';

const EYE_M = 1.5,
  BODY_HEIGHT_M = 1.6,
  /** Forward travel of the passenger eyes when leaning down to see the lap. */
  SEATED_LEAN_M = 0.17,
  BACK_M = 3,
  UP_M = 1,
  /** Share of the eye height the first-person view loses when the player lies down. */
  FP_FALL_DROP = 0.65,
  /** Longest step of the knockdown clock, s: the app clamps its frames the same way. */
  MAX_KNOCKDOWN_STEP_S = 0.1,
  /** The body moves by at most this much time and way per frame. */
  LONGEST_FRAME_S = 0.1,
  LONGEST_STEP_M = 2,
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
  /** Time the camera takes to the place of a scene and back, s. */
  SCENE_VIEW_IN_S = 0.45,
  FOV = (70 * Math.PI) / 180;

/** A body that hangs on a cord: its middle and how it is turned. */
export interface HangingBody {
  x: number;
  y: number;
  z: number;
  rotation: Quaternion;
}

/** Where a scene is watched from. */
export interface SceneView {
  eye: Vector3;
  aim: Vector3;
}

interface PassengerSeat {
  /** A standing rider's signed aisle speed relative to the floor (m/s). */
  walking?: number;
  eyeY?: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export type PlayerCameraMode = 'first' | 'third' | 'orbit';

const NEXT_MODE: Record<PlayerCameraMode, PlayerCameraMode> = {
  first: 'third',
  third: 'orbit',
  orbit: 'first',
};

export function thirdPersonBackFromYaw(yaw: number): [number, number, number] {
  return [Math.sin(yaw), 0, Math.cos(yaw)];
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
  let chosen: PlayerCameraMode = 'first';
  /** A fight or a dance shows the body for a while; the player's own choice comes back after it. */
  let borrowed: PlayerCameraMode | null = null;
  /** Where a scene looks from, and how far the camera has gone there, 0..1. */
  let sceneView: SceneView | null = null;
  let sceneOn = false;
  let sceneShare = 0;
  /** A scene has put the body somewhere unseen, such as inside a car. */
  let hidden = false;
  let passenger = false;
  let hanging: HangingBody | null = null;
  let viewYaw = 0;
  let viewPitch = 0;
  let bodyHeight = BODY_HEIGHT_M;
  let eyeHeight = EYE_M;
  const body = createPlayerFigure(scene, 'player-body', bodyHeight);
  body.setVisible(false);
  // The own body steps by the distance it went.
  let lastX = 0;
  let lastZ = 0;
  let lastSeenAt = performance.now();
  /** Ground under the last step on it: the shadow stays there during a jump. */
  let groundY = 0;
  const shake = createCameraShake();
  const knockdown = createKnockdown();
  const thrown = createThrownBody(body, knockdown);
  const feet = { x: 0, y: 0, z: 0 };
  let bodyYaw = 0;
  /** Only a car knockdown is watched from above; 0 normal view .. 1 overhead. */
  let overhead = false;
  let overheadBlend = 0;
  const arm = createCameraArm();
  const trafficView = createTrafficView();
  let nearbyCars: NearbyCars | null = null;
  const sight = new Vector3();
  /** An indoor place keeps the camera inside its own walls. */
  let indoors: ((target: Vector3, desired: Vector3) => Vector3) | null = null;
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
    const mode = borrowed ?? chosen;
    const now = performance.now();
    const dt = Math.max(0, (now - lastSeenAt) / 1000);
    const distance = Math.hypot(x - lastX, z - lastZ);
    const behind = thrown.settle(dt);
    const seatDrop = b.sitting
      ? b.sitting.share * ((body.hipM() ?? 0.85) - b.sitting.height - 0.09)
      : 0;
    const target = new Vector3(x + behind.x, y + eyeHeight - seatDrop, z + behind.z);
    lastX = x;
    lastZ = z;
    lastSeenAt = now;
    const fallen = knockdown.step(Math.min(MAX_KNOCKDOWN_STEP_S, dt));
    if (!passenger) {
      // Looking out of the own body one sees it below; not while it falls or gets up elsewhere.
      const eyes = mode === 'first' && !sceneOn;
      const apart = fallen > 0 || behind.x !== 0 || behind.z !== 0;
      body.setEyes(eyes);
      body.setVisible(!hidden && !(eyes && apart));
    }
    feet.x = x;
    feet.y = y;
    feet.z = z;
    bodyYaw = yaw;
    if (!passenger) thrown.pose(feet, yaw, bodyHeight, fallen);
    if (hanging) {
      body.root.position.set(hanging.x, hanging.y, hanging.z);
      body.root.rotationQuaternion = hanging.rotation;
    }
    if (b.grounded || y < groundY) groundY = y;
    // A teleport is no step.
    const metres = distance > LONGEST_STEP_M ? 0 : distance;
    if (!passenger)
      body.step(
        {
          dt: Math.min(LONGEST_FRAME_S, dt),
          metres,
          airborne: !b.grounded && !b.mantle,
          sitting: b.sitting ?? null,
          mantle: b.mantle ?? null,
          tuck: b.tuck ?? 0,
          climb: b.climb
            ? {
                ahead: (x - b.climb.x) * Math.sin(yaw) + (z - b.climb.z) * Math.cos(yaw),
                up: b.climb.y - y,
                grip: b.climb.grip,
                rise: b.climb.rise,
              }
            : null,
          windup: (b.windup ?? 0) > 0,
          vy: b.vy,
          swim: b.swimming === true,
        },
        // No shadow hangs in the air with the body.
        hanging ? -Infinity : groundY,
      );
    // In both external views the body turns independently of the mouse.
    const orbit = mode === 'orbit';
    const aimYaw = mode !== 'first' ? (lookYaw ?? yaw) : yaw;

    const f = forwardFromYawPitch(aimYaw, pitch);
    const forward = new Vector3(f[0], f[1], f[2]);
    let desired = target;
    let aim = target.add(forward);
    if (mode === 'third') {
      const back = thirdPersonBackFromYaw(aimYaw);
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
    if (mode === 'first' || distance > LONGEST_STEP_M) arm.reset();
    let pos =
      mode === 'first'
        ? desired
        : indoors
          ? indoors(target, desired)
          : arm.follow(target, clearOfObstacles(scene, target, desired), dt);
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
      if (!indoors) pos = arm.clip(target, pos);
      aim = Vector3.Lerp(aim, middle, overheadBlend);
    }
    if (nearbyCars && !indoors && mode !== 'first') {
      // The body's middle: on the feet while standing, along the fall once lying.
      const way = knockdown.direction ?? { x: -Math.sin(yaw), z: -Math.cos(yaw) };
      const reach = (fallen * bodyHeight) / 2;
      sight.set(
        x + way.x * reach,
        y + SIGHT_UP_M + (DOWN_VIEW_AIM_M - SIGHT_UP_M) * fallen,
        z + way.z * reach,
      );
      if (trafficView.apply(nearbyCars, sight, y, dt, pos, aim))
        pos = arm.clip(target, clearOfObstacles(scene, sight, pos));
    } else trafficView.reset();
    // Out of the own head there is only a cut: on the way one would see it from inside.
    if (mode === 'first') sceneShare = Number(sceneOn);
    else sceneShare = Math.min(1, Math.max(0, sceneShare + (sceneOn ? dt : -dt) / SCENE_VIEW_IN_S));
    if (sceneView && sceneShare > 0) {
      const share = sceneShare * sceneShare * (3 - 2 * sceneShare);
      pos = Vector3.Lerp(pos, clearOfObstacles(scene, sceneView.aim, sceneView.eye), share);
      aim = Vector3.Lerp(aim, sceneView.aim, share);
    }
    body.setObscured(mode !== 'first' && !passenger && !sceneShare && arm.tooClose(target, pos));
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
    wheel: body.wheel,
    get firstPerson() {
      return (borrowed ?? chosen) === 'first';
    },
    /** The mode the player chose. */
    get mode() {
      return chosen;
    },
    /** The mode that shows now. */
    get shown() {
      return borrowed ?? chosen;
    },
    toggle() {
      chosen = NEXT_MODE[borrowed ?? chosen];
      borrowed = null;
    },
    setMode(next: PlayerCameraMode) {
      chosen = next;
      borrowed = null;
    },
    /** Another mode for a while, until null or until the player chooses one. */
    borrow(next: PlayerCameraMode | null) {
      borrowed = next;
    },
    /** A scene shows the body from its own place until null. */
    setScene(view: SceneView | null) {
      sceneOn = view !== null;
      if (view) sceneView = view;
    },
    /** The scene is over at once: another camera takes the picture. */
    cutScene() {
      sceneOn = false;
      sceneView = null;
      sceneShare = 0;
    },
    /** The own body: moves, and the moments of a scene. */
    body: {
      act: body.act,
      pray: body.pray,
      candle: body.candle,
      pump: body.pump,
      needsScarf: body.needsScarf,
      stop: body.stopAct,
      acting: body.acting,
      hold: body.hold,
      placeIn: body.placeIn,
      hipM: body.hipM,
      handAt: body.handAt,
      soleAt: body.soleAt,
      /** Feet and heading of the body as drawn this frame. */
      at: () => ({ ...feet, yaw: bodyYaw }),
      preload: body.preload,
      cuff: body.setCuffs,
      raise: body.setRaised,
    },
    /** Hangs the body in the air instead of standing it on its feet, until null. */
    setHang(at: HangingBody | null) {
      hanging = at;
      if (!at) body.root.rotationQuaternion = null;
    },
    height: () => bodyHeight,
    /** Keeps the body unseen whatever the camera, until false. */
    setHidden(on: boolean) {
      hidden = on;
      if (on) body.setVisible(false);
    },
    /** Draw the same avatar at the latest vehicle pose, after traffic has moved. */
    setPassengerSeat(seat: PassengerSeat | null) {
      if (!seat) {
        if (passenger) {
          body.hold(null);
          body.setVisible(false);
        }
        passenger = false;
        return;
      }
      passenger = true;
      body.setObscured(false);
      const eyes = (borrowed ?? chosen) === 'first';
      // The car has moved since the walker's interpolation. Keep the free look even
      // while the seated pose loads, and never show the standing body in its place.
      if (eyes && !hidden && seat.eyeY !== undefined) {
        const lean = SEATED_LEAN_M * Math.max(0, -Math.sin(viewPitch));
        camera.position.set(
          seat.x - lean * Math.sin(seat.yaw),
          seat.eyeY,
          seat.z - lean * Math.cos(seat.yaw),
        );
      }
      if (seat.walking !== undefined) {
        body.hold(null);
        body.setEyes(eyes);
        body.setVisible(!hidden);
        const dt = Math.min(LONGEST_FRAME_S, camera.getEngine().getDeltaTime() / 1000);
        placeBody(body.root, seat, bodyHeight, seat.yaw + (seat.walking < 0 ? Math.PI : 0), 0);
        body.step(
          { dt, metres: Math.abs(seat.walking) * dt, airborne: false, windup: false },
          seat.y,
        );
        return;
      }
      const clip = 'sit_bench';
      const pelvis = body.placeIn(clip, 0);
      body.setEyes(eyes);
      body.setVisible(!hidden && pelvis !== null);
      if (hidden) return;
      if (!pelvis) return body.preload();
      // The clip's pelvis offset is in the model's +Z-forward frame.
      const cos = Math.cos(seat.yaw),
        sin = Math.sin(seat.yaw);
      const at = {
        x: seat.x + pelvis.x * cos + pelvis.z * sin,
        y: seat.y - (body.hipM() ?? 0) - pelvis.y,
        z: seat.z - pelvis.x * sin + pelvis.z * cos,
      };
      placeBody(body.root, at, bodyHeight, seat.yaw, 0);
      body.hold({ clip, timeS: 0, passenger: true });
      body.step({ dt: 1 / 60, metres: 0, airborne: false, windup: false }, -Infinity);
    },
    /** Hides the own body while an external camera (the city drive) owns the frame. */
    setBodyVisible(visible: boolean) {
      body.setVisible(visible && (borrowed ?? chosen) !== 'first');
    },
    setHeight(height: number) {
      bodyHeight = height;
      eyeHeight = Math.min(EYE_M, height - 0.1);
      body.setHeight(height);
    },
    /** Applies the editor look to the own body at once (third/orbit view). */
    setLook(next: PlayerLook) {
      body.setLook(next);
    },
    setServiceUniform: body.setServiceUniform,
    /** Whether the own body is loaded and shown. */
    bodyReady: body.ready,
    get: () => ({
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      yaw: viewYaw,
      pitch: viewPitch,
    }),
    update,
    setWalls: arm.setWalls,
    setClip(clip: ((target: Vector3, desired: Vector3) => Vector3) | null) {
      indoors = clip;
      arm.reset();
    },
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
    knockDown(kind: FallKind, direction?: FallDirection) {
      knockdown.knockDown(kind, direction);
      overhead = kind === 'car' || kind === 'beaten';
    },
    standUp() {
      knockdown.standUp();
      if (body.root.rotation.x !== 0) {
        placeBody(body.root, feet, bodyHeight, bodyYaw, 0);
      }
    },
    /** Where the clip of a fall has carried the player, to be walked there before `standUp`. */
    risenAt: (): Place | null => thrown.end(feet),
    /** The walker now stands at `to`; the view glides after it from `from`. */
    settleFrom(from: Place | null, to: Place) {
      thrown.release(from, to);
    },
    /** The clip that shows the fall now, for the replay. */
    fall: () => knockdown.clip(bodyYaw),
    dispose() {
      camera.dispose();
      body.dispose();
    },
  };
}
