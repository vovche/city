// Getting into and out of the helicopter: on the ground, on a bridge and on a flat roof, and the
// way back beside the pad after a crash.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { boxDistance, boxFromPose } from '../drive/city-collision';
import {
  HELI_ABANDON_M,
  HELI_ENTER_DISTANCE_M,
  HELI_ENTER_HEIGHT_M,
  HELI_HALF_LENGTH_M,
  HELI_HALF_WIDTH_M,
  HELI_RESPAWN_M,
  HELI_RUNTIME_ID,
} from '../drive/helicopter-site';
import { findExitPlacement, type WalkerHeights } from '../drive/onfoot';
import { clipAboveRoofs, findRoofExit, roofHeights } from '../drive/roof-walk';
import type { Session } from './session';

const ROOF_REFUSAL = {
  pitched: 'Дах скатний або нерівний — тут не вийти. Сядь на плаский дах або на землю.',
  small: 'Тут замало місця, щоб вийти.',
} as const;

export interface HeliBoardingHooks {
  onBoard(): void;
  onStepOut(): void;
}

export interface HeliBoarding {
  board(): void;
  leave(): void;
  /** Once a frame: the return after a crash and everything about roofs. */
  frame(): void;
  /** The landed helicopter, when the walker at (x, y, z) can climb in. */
  near(x: number, y: number, z: number): Session['heliCandidate'];
}

export function createHeliBoarding(s: Session, hooks: HeliBoardingHooks): HeliBoarding {
  const board = (): void => {
    const helicopter = s.helicopter;
    if (!helicopter || s.heliActive) return;
    const pose = helicopter.pose();
    // From a roof: the walker is left behind, not standing up there.
    s.walker?.place(pose.x, pose.z, pose.yaw);
    s.playerCamera.setClip(null);
    roofClip = false;
    s.heliActive = true;
    helicopter.board();
    s.collision?.removeRuntime(HELI_RUNTIME_ID);
    s.walk = true;
    s.scene.activeCamera = s.playerCamera.camera;
    s.playerCamera.setBodyVisible(false);
    s.touchControls.setDriving(true);
    s.touchControls.setHelicopter(true);
    s.hud.setSpeed(0);
    s.input.setLook(pose.yaw, 0);
    s.pitch = 0;
    hooks.onBoard();
  };

  const leave = (): void => {
    const helicopter = s.helicopter;
    if (!helicopter || !s.heliActive || !s.walker || !s.collision) return;
    if (!helicopter.landed()) return;
    const pose = helicopter.pose();
    if (pose.on === 'tree') {
      helicopter.notice('Тут вийти не можна — сядь на землю.');
      return;
    }
    const heli = heliBox(pose);
    if (pose.on === 'roof') {
      const exit = findRoofExit(helicopter.world, pose, heli);
      if (typeof exit === 'string') {
        helicopter.notice(ROOF_REFUSAL[exit]);
        return;
      }
      stepOut(helicopter, pose, exit, roofHeights(helicopter.world, pose, heli));
      return;
    }
    // On a bridge the player stays on the deck.
    const onDeck = (x: number, z: number): boolean =>
      Math.abs((s.collision!.deckAt(x, z) ?? -Infinity) - pose.y) < 1;
    const placement = findExitPlacement(
      s.collision,
      s.water,
      {
        x: pose.x,
        z: pose.z,
        yaw: pose.yaw,
        halfLength: HELI_HALF_LENGTH_M,
        halfWidth: HELI_HALF_WIDTH_M,
      },
      7,
      pose.on === 'deck' ? onDeck : undefined,
    );
    if (!placement) {
      helicopter.notice('Тут замало місця, щоб вийти.');
      return;
    }
    stepOut(helicopter, pose, placement);
  };

  /** After a crash the helicopter is back on its pad and the player, unhurt, beside it. */
  const respawnBesidePad = (): void => {
    const helicopter = s.helicopter;
    if (!helicopter?.takeRespawn() || !s.heliActive || !s.walker || !s.collision) return;
    const pose = helicopter.pose();
    // A few steps to the left, looking at the helicopter: it is seen whole and ready again.
    const beside = {
      x: pose.x - Math.cos(pose.yaw) * HELI_RESPAWN_M,
      z: pose.z + Math.sin(pose.yaw) * HELI_RESPAWN_M,
      yaw: pose.yaw - Math.PI / 2,
    };
    stepOut(helicopter, pose, beside);
  };

  const heliBox = (pose: { x: number; z: number; yaw: number }) =>
    boxFromPose(pose.x, pose.z, pose.yaw, HELI_HALF_LENGTH_M, HELI_HALF_WIDTH_M);

  /** Set while the camera is held above the roofs. */
  let roofClip = false;

  /** The camera over roofs, and a helicopter left on one goes home once the player is away. */
  const followRoofs = (): void => {
    const { helicopter, walker } = s;
    if (!helicopter || !walker) return;
    const aloft = walker.aloft() && s.onFoot();
    if (aloft !== roofClip && !s.site) {
      roofClip = aloft;
      const { world } = helicopter;
      s.playerCamera.setClip(
        aloft
          ? (target, desired) => {
              const { x, y, z } = clipAboveRoofs(world, target, desired);
              return new Vector3(x, y, z);
            }
          : null,
      );
    }
    const pose = helicopter.pose();
    if (s.heliActive || pose.on !== 'roof' || walker.aloft()) return;
    const at = walker.get();
    if (Math.hypot(at.x - pose.x, at.z - pose.z) < HELI_ABANDON_M) return;
    const home = helicopter.site;
    helicopter.place(home.x, home.z, home.yaw);
    s.collision?.addRuntime(HELI_RUNTIME_ID, heliBox(home));
  };

  const stepOut = (
    helicopter: NonNullable<Session['helicopter']>,
    pose: { x: number; y?: number; z: number; yaw: number },
    placement: { x: number; z: number; yaw: number },
    roof?: WalkerHeights,
  ): void => {
    if (!s.walker || !s.collision) return;
    s.heliActive = false;
    helicopter.leave();
    // On a roof it is in nobody's way down in the street.
    if (roof) s.walker.placeAloft(placement.x, pose.y!, placement.z, placement.yaw, roof);
    else {
      s.collision.addRuntime(HELI_RUNTIME_ID, heliBox(pose));
      s.walker.place(placement.x, placement.z, placement.yaw);
    }
    s.snapToWalker();
    s.playerCamera.setBodyVisible(true);
    s.touchControls.setHelicopter(false);
    s.touchControls.setDriving(false);
    s.hud.setSpeed(null);
    s.hud.setAltitude(null);
    s.pitch = s.input.getLook().pitch;
    s.input.setLook(placement.yaw, s.pitch);
    s.playerCamera.update(s.previous!, s.current!, 1, s.pitch, placement.yaw);
    hooks.onStepOut();
  };

  return {
    board,
    leave,
    frame() {
      respawnBesidePad();
      followRoofs();
    },
    near(x, y, z) {
      const helicopter = s.helicopter;
      if (!helicopter?.landed()) return null;
      const pose = helicopter.pose();
      const dist = boxDistance(heliBox(pose), x, z);
      if (dist > HELI_ENTER_DISTANCE_M || Math.abs(pose.y - y) >= HELI_ENTER_HEIGHT_M) return null;
      return { dist, x: pose.x, z: pose.z, yaw: pose.yaw };
    },
  };
}
