// The sweeps the train cars made in the latest crossing update, one box per real car mesh.
// Only a car that was actually driven along its route is listed: nothing for a standing train
// or a jump (reversal, debug placement).
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { ImpactPose, MovingBody } from './impact-geometry';

export interface CarSize {
  length: number;
  width: number;
  height: number;
}

export interface TrainSweeps {
  /** Takes the cars' current transforms as the start of this step. */
  begin(train: number): void;
  /** Takes the cars' current transforms as the end of the step and lists the sweeps. */
  end(train: number): void;
  clear(): void;
  forEach(visit: (body: MovingBody) => void): void;
}

const pose = (): ImpactPose => ({ x: 0, y: 0, z: 0, yaw: 0 });

function read(car: AbstractMesh, out: ImpactPose): void {
  out.x = car.position.x;
  out.y = car.position.y;
  out.z = car.position.z;
  out.yaw = car.rotation.y;
}

export function createTrainSweeps(
  trains: readonly (readonly AbstractMesh[])[],
  sizes: readonly CarSize[],
): TrainSweeps {
  const bodies: MovingBody[][] = trains.map(cars =>
    cars.map((_, i) => ({ ...sizes[i]!, from: pose(), to: pose() })),
  );
  const moved = trains.map(() => false);
  return {
    begin(train) {
      moved[train] = false;
      trains[train]!.forEach((car, i) => read(car, bodies[train]![i]!.from));
    },
    end(train) {
      moved[train] = true;
      trains[train]!.forEach((car, i) => read(car, bodies[train]![i]!.to));
    },
    clear() {
      moved.fill(false);
    },
    forEach(visit) {
      for (let t = 0; t < bodies.length; t++) {
        if (moved[t]) for (const body of bodies[t]!) visit(body);
      }
    },
  };
}
