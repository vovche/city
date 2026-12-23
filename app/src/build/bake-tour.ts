import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { BUTTON } from '../game/state';
import { clampPitch, forwardFromYawPitch } from '../camera/pose';
import { createCityCollision, type NearProbe } from '../drive/city-collision';
import type { DriveSurface, DynamicObstacles } from '../drive/drive';
import { createHeroCars } from '../drive/hero/hero-car';
import { createCityWalker } from '../drive/onfoot';
import type { SurfaceHeightSource } from '../drive/surface-index';
import { createWaterField, waterTrianglesFromMeshes, type WaterField } from '../drive/water-field';
import { createTourDrive } from './bake-tour-drive';
import { findTourStart, tourGround, type TourTarget } from './bake-tour-placement';

const EYE_HEIGHT_M = 1.7;
const LOOK_RAD_PER_PX = 0.0022;
const MAX_FRAME_S = 0.05;
const NEAR_M = 0.1;
const CHASE_BACK_M = 9.2;
const CHASE_UP_M = 3.5;
const CHASE_GROUND_CLEARANCE_M = 0.8;
const CHASE_AIM_M = 6;
const CHASE_AIM_UP_M = 1.1;
const CHASE_FOLLOW_PER_S = 6.5;

interface TourPose extends TourTarget {
  y: number;
  speed: number;
}

export interface TourServices {
  water?: WaterField | null;
  ground?: SurfaceHeightSource;
  obstacles?: DynamicObstacles | null;
  near?: NearProbe | null;
}

export interface BakeTour {
  /** Advances the tour by dt seconds, with KeyboardEvent.code values. */
  update(dt: number, keys: ReadonlySet<string>): void;
  /** Pointer movement in pixels. */
  look(dx: number, dy: number): void;
  /** Y is the support/feet height. Car speed is signed in metres per second. */
  pose(): TourPose;
  dispose(): void;
}

export function createBakeTour(
  scene: Scene,
  surface: DriveSurface,
  kind: 'drive' | 'walk',
  target: TourTarget,
  services: TourServices = {},
): BakeTour {
  const collision = createCityCollision(surface);
  collision.setNearProbe(services.near ?? null);
  const sharedWater = services.water;
  const water = sharedWater ?? createWaterField();
  if (!sharedWater) {
    water.addTile('tour', waterTrianglesFromMeshes(scene.meshes.filter(mesh => mesh.isEnabled())));
  }
  const ground = tourGround(collision, water, services.ground);
  const start = findTourStart(surface, kind, target, ground);
  if (!start) throw new Error('Поруч немає безпечного місця для початку.');

  const previousCamera = scene.activeCamera;
  const previousCameras = scene.activeCameras;
  const camera = new TargetCamera('bake-tour', Vector3.Zero(), scene, false);
  camera.minZ = NEAR_M;
  if (previousCamera) camera.maxZ = previousCamera.maxZ;
  const tourCameras = previousCameras?.length ? [camera] : null;

  const walker =
    kind === 'walk'
      ? createCityWalker(collision, water, services.ground ? ground.surfaceAt : undefined)
      : null;
  walker?.place(start.x, start.z, start.yaw);
  const drive =
    kind === 'drive' ? createTourDrive(scene, collision, surface, start, ground, services) : null;
  const heroes = drive ? createHeroCars(scene) : null;
  const model = heroes?.create('sedan', 0);

  let current: TourPose = { ...start, y: walker?.get().y ?? drive!.pose().y, speed: 0 };
  let pitch = 0;
  let seq = 0;
  let disposed = false;
  const aim = Vector3.Zero();

  const showWalker = () => {
    const { x, y, z, yaw } = current;
    camera.position.set(x, y + EYE_HEIGHT_M, z);
    const [fx, fy, fz] = forwardFromYawPitch(yaw, pitch);
    camera.setTarget(aim.set(x + fx, y + EYE_HEIGHT_M + fy, z + fz));
  };
  const showCar = (step?: number) => {
    if (!drive || !heroes || !model) return;
    const { x, y, z, yaw, speed, pitch, roll } = drive.pose();
    current = { x, y, z, yaw, speed };
    heroes.setPose(model, x, y, z, yaw);
    model.rotation.x = pitch;
    model.rotation.z = roll;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const cx = x - fx * CHASE_BACK_M;
    const cz = z - fz * CHASE_BACK_M;
    const follow = step === undefined ? 1 : 1 - Math.exp(-step * CHASE_FOLLOW_PER_S);
    camera.position.x += (cx - camera.position.x) * follow;
    camera.position.z += (cz - camera.position.z) * follow;
    const floor = ground.heightAt(camera.position.x, camera.position.z) + CHASE_GROUND_CLEARANCE_M;
    camera.position.y = Math.max(
      floor,
      camera.position.y + (y + CHASE_UP_M - camera.position.y) * follow,
    );
    camera.setTarget(aim.set(x + fx * CHASE_AIM_M, y + CHASE_AIM_UP_M, z + fz * CHASE_AIM_M));
  };

  if (walker) showWalker();
  else showCar();
  if (tourCameras) scene.activeCameras = tourCameras;
  scene.activeCamera = camera;

  return {
    update(dt, keys) {
      if (disposed || !Number.isFinite(dt) || dt <= 0) return;
      const step = Math.min(MAX_FRAME_S, dt);
      const forward =
        Number(keys.has('KeyW') || keys.has('ArrowUp')) -
        Number(keys.has('KeyS') || keys.has('ArrowDown'));
      const right =
        Number(keys.has('KeyD') || keys.has('ArrowRight')) -
        Number(keys.has('KeyA') || keys.has('ArrowLeft'));
      const shift = keys.has('ShiftLeft') || keys.has('ShiftRight');
      if (walker) {
        const { x, y, z, yaw } = walker.step(
          {
            seq: ++seq,
            forward,
            strafe: right,
            yaw: current.yaw,
            pitch,
            buttons: shift ? BUTTON.SPRINT : 0,
          },
          step,
        );
        current = { x, y, z, yaw, speed: Math.hypot(x - current.x, z - current.z) / step };
        showWalker();
      }
      if (drive) {
        drive.update(step, forward, right, shift);
        showCar(step);
      }
    },
    look(dx, dy) {
      if (disposed || !walker || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
      const yaw = current.yaw - dx * LOOK_RAD_PER_PX;
      current.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      pitch = clampPitch(pitch - dy * LOOK_RAD_PER_PX);
      showWalker();
    },
    pose: () => ({ ...current }),
    dispose() {
      if (disposed) return;
      disposed = true;
      if (!sharedWater) water.clear();
      drive?.dispose();
      if (scene.isDisposed) return;
      const restoreActive = scene.activeCamera === camera;
      if (tourCameras && scene.activeCameras === tourCameras) {
        scene.activeCameras = previousCameras?.some(other => other.isDisposed())
          ? previousCameras.filter(other => !other.isDisposed())
          : previousCameras;
      }
      camera.dispose();
      if (restoreActive) scene.activeCamera = previousCamera?.isDisposed() ? null : previousCamera;
      model?.dispose();
      heroes?.dispose();
    },
  };
}
