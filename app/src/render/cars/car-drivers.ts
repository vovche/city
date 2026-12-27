// Read the transforms already prepared for the body draw. Traffic has no Mesh of its own.
import { seatFrame } from '../../drive/seat-frame';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { CAR_FLOATS, DENT_OFFSET, LOOK_OFFSET } from '../../traffic/car-instances';
import { besideSeat, CAR_CABINS, trafficDriverId, bodyDriverId } from '../../traffic/car-cabin';
import type { CarBody, CarList, CarDrivers } from '../../traffic/car-renderer';

export const CABIN_RANGE_M = 12;
// The passenger sample can be a tick behind traffic on slow frames.
const RIDING_TOLERANCE_M = 2;
const DOOR_AT = 3;

export function carDrivers(
  lists: Set<CarList>,
  bodies: Set<CarBody>,
  lean: boolean,
  aboard: () => { x: number; y: number; z: number } | null,
): CarDrivers {
  const world = new Matrix();
  return (eye, visit) => {
    const cabin = aboard();
    const insideOnly = lean && !cabin;
    const origin = lean && cabin ? cabin : eye;
    const radius = lean ? RIDING_TOLERANCE_M : CABIN_RANGE_M;
    const near = (m: ArrayLike<number>, i = 0) => {
      const x = m[i + 12]! - origin.x,
        y = m[i + 13]! - origin.y,
        z = m[i + 14]! - origin.z;
      return x * x + y * y + z * z < radius * radius;
    };
    for (const list of lists) {
      if (insideOnly) break;
      const { data, count, spec } = list;
      const seat = CAR_CABINS[spec.id];
      if (!seat) continue;
      for (let i = 0; i < count * CAR_FLOATS; i += CAR_FLOATS) {
        if (data[i + LOOK_OFFSET + 3]! % 2 !== 1 || !near(data, i)) continue;
        Matrix.FromArrayToRef(data, i, world);
        visit(
          trafficDriverId(data[i + DENT_OFFSET + 3]! - 1),
          world,
          seat,
          data[i + LOOK_OFFSET + 2]!,
          spec.id.startsWith('police-'),
        );
      }
    }
    for (const car of bodies) {
      car.seatTravel = 0;
      if (insideOnly && !car.cockpit) continue;
      const { model, mesh, lights, look, lean: body } = car;
      const seat = CAR_CABINS[model];
      if (!seat || (!lights && car.rider === undefined) || !mesh.isEnabled() || body[DOOR_AT]! > 0)
        continue;
      const m = mesh.computeWorldMatrix();
      if (!car.cockpit && !near(m.m)) continue;
      seatFrame(m, body, world);
      if (car.rider !== undefined) visit(car.rider, world, besideSeat(seat), 0, false);
      if (lights)
        visit(bodyDriverId(mesh.uniqueId), world, seat, look[2]!, model.startsWith('police-'), car);
    }
  };
}
