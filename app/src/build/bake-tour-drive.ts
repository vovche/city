import type { Scene } from '@babylonjs/core/scene';
import { computeCarPose, SURFACE_CLEARANCE_M } from '../drive/car-ground';
import type { CityCollision } from '../drive/city-collision';
import { createDriveMode, type DriveSurface } from '../drive/drive';
import { CAR_DIMENSIONS } from '../traffic/car-model';
import type { TourServices } from './bake-tour';
import type { TourTarget, tourGround } from './bake-tour-placement';

// Matches the drive mode's wheel height above the DEM when no rendered surface is loaded.
const ROAD_LIFT_M = 0.2;

export function createTourDrive(
  scene: Scene,
  collision: CityCollision,
  surface: DriveSurface,
  start: TourTarget,
  ground: ReturnType<typeof tourGround>,
  services: TourServices,
) {
  const drive = createDriveMode(scene, surface, collision, undefined, services.ground, {
    hud: false,
    canMove: ground.carClear,
  });
  drive.setObstacles(services.obstacles ?? null);
  drive.setNearProbe(services.near ?? null);
  drive.place(start.x, start.z, start.yaw);
  drive.setActive(true);

  const { length, width } = CAR_DIMENSIONS.sedan;
  const fallbackAt = (x: number, z: number) =>
    collision.heightAt(x, z) + ROAD_LIFT_M - SURFACE_CLEARANCE_M;

  return {
    update: drive.update,
    dispose: drive.dispose,
    pose() {
      const pose = drive.pose();
      const { x, z, yaw } = pose;
      return {
        ...pose,
        ...computeCarPose(x, z, yaw, length, width, ground.surfaceAt, fallbackAt),
      };
    },
  };
}
