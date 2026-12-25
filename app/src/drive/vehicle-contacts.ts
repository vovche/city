// What the driven car can hit besides buildings: the drive asks, `src/destruction` answers.
import type { RailBreak } from './city-collision';
import type { VehicleState } from './vehicle-dynamics';

export interface VehicleContacts {
  /** Before the steps of one frame; the car travels at most `reach` metres in it. */
  begin(x: number, z: number, reach: number): void;
  /** One step: may push the car (`at` is its middle) and change its speed. */
  resolve(at: { x: number; z: number }, car: VehicleState, dt: number): void;
  /** The car met a building at (x, z) with `into` m/s along the inward normal. */
  wall(x: number, z: number, nx: number, nz: number, into: number): void;
  /** The car has just gone through bridge railing at this velocity. */
  rails(broken: readonly RailBreak[], vx: number, vz: number): void;
  /** After the last step of the frame. */
  end(): void;
}
