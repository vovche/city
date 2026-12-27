import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  COLUMN_TILT_RAD,
  RIM_M,
  STEER_RATIO,
  WHEEL_BELOW_EYE_M,
  WHEEL_FORWARD_M,
  WHEEL_TURN_LIMIT,
  type CarCabin,
} from '../../traffic/car-cabin';
import { BusDetails } from '../bus-details';
import { detailedMesh, type Colour } from '../bus-parts';
import { BLACK } from './van-fittings';

const SEAT: CarCabin = {
  x: 0.431,
  eye: 1.55,
  z: -0.696,
  top: 1.147,
  edge: -1.31,
  half: 0.78,
  rear: null,
  style: 'utility',
};
const TRIM: Colour = [0.165, 0.174, 0.198];
const STEEL: Colour = [0.494, 0.502, 0.521];

/** The seated pose solves both wrists to this rim at the actual steering angle. */
export function vanCabin(scene: Scene, body: Mesh) {
  const part = new BusDetails();
  const segments = 22;
  const point = (index: number): [number, number, number] => {
    const a = (index * Math.PI * 2) / segments;
    return [RIM_M * Math.cos(a), RIM_M * Math.sin(a), 0];
  };
  for (let i = 0; i < segments; i++) part.tube(BLACK, 0.017, point(i), point(i + 1));
  for (const side of [-1, 1]) {
    part.tube(TRIM, 0.022, [0, -0.013, -0.012], [side * 0.166, 0.024, 0]);
    part.tube(TRIM, 0.016, [0, -0.04, -0.011], [side * 0.075, -0.15, 0]);
  }
  part.turn(
    [0, 0, -0.091],
    [0, 0, 1],
    14,
    [
      [0.041, 0, 0, BLACK],
      [0.056, 0.058, 0, TRIM],
      [0.062, 0.081, 0.6, BLACK],
      [0.016, 0.087, 1, STEEL],
    ],
    true,
  );
  const wheel = detailedMesh(scene, 'inspection/steering', part.data());
  wheel.parent = body;
  wheel.position.set(-SEAT.x, SEAT.eye - WHEEL_BELOW_EYE_M, SEAT.z - WHEEL_FORWARD_M);
  wheel.rotation.x = -COLUMN_TILT_RAD;
  return {
    seat: SEAT,
    angle: 0,
    steer(value: number) {
      this.angle = value;
      wheel.rotation.z = Math.max(
        -WHEEL_TURN_LIMIT,
        Math.min(WHEEL_TURN_LIMIT, value * STEER_RATIO),
      );
    },
  };
}
