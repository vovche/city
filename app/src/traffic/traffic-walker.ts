// Pure "is the walker in my way?" look-ahead for traffic: along the car's own ribbon, so bends,
// turns at junctions and U-turns are seen as they will be driven. No Babylon imports.
import { hitsPerson, type ImpactPoint, type MovingBody } from '../drive/impact-geometry';
import { LANE_OFFSET_M } from './traffic-graph';
import { RIBBON_STEP_M, type Ribbon } from './traffic-ribbon';

/** Comfortable braking for a person: 14 m/s stops in ~33 m. */
export const WALKER_BRAKE_MPS2 = 3;
/** The nose rests this far before the walker's centre, m. */
export const WALKER_STOP_GAP_M = 1.5;
const WALKER_RADIUS_M = 0.38;
/** Extra side room on the kerb side; small, so pavement walkers do not stop cars. */
const KERB_MARGIN_M = 0.15;
/** Towards the centre line the whole half lane counts, so someone on the line is respected. */
const CENTRE_REACH_M = LANE_OFFSET_M + 0.1;
/** A road height further than this from the walker's soles is another level (bridge), m. */
const SAME_LEVEL_M = 1.5;
/** A resting car stays put for a walker this far beyond its nose, m. */
const HOLD_AHEAD_M = WALKER_STOP_GAP_M + 0.5;
/** Halvings of one step when looking for the first contact: under 1 cm at any frame rate. */
const CONTACT_HALVINGS = 8;
/** A way within about 45° of the street passes its gates. */
const ACROSS_COS = 0.7;

export interface BumperCar {
  x: number;
  y: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
}

/** Metres the car may still travel before resting in front of the walker (Infinity: clear). */
export function walkerRoom(
  ribbon: Ribbon,
  travel: number,
  car: BumperCar,
  walker: ImpactPoint,
): number {
  const half = car.length / 2;
  const reach = (ribbon.end - 1) * RIBBON_STEP_M - travel;
  const nearX = walker.x - car.x;
  const nearZ = walker.z - car.z;
  if (nearX * nearX + nearZ * nearZ > reach * reach) return Number.POSITIVE_INFINITY;
  const kerbReach = car.width / 2 + WALKER_RADIUS_M + KERB_MARGIN_M;
  for (let k = Math.max(Math.floor(travel / RIBBON_STEP_M), ribbon.first); k < ribbon.end; k++) {
    const dx = walker.x - ribbon.x(k);
    const dz = walker.z - ribbon.z(k);
    const hx = ribbon.hx(k);
    const hz = ribbon.hz(k);
    const along = dx * hx + dz * hz;
    const side = dz * hx - dx * hz; // positive towards the kerb
    const distance = k * RIBBON_STEP_M - travel + along;
    // A walker the nose already passed (beside, behind, inside) never holds the car.
    if (
      Math.abs(along) <= RIBBON_STEP_M &&
      distance > half &&
      side <= kerbReach &&
      side >= -CENTRE_REACH_M &&
      Math.abs(walker.y - ribbon.y(k)) <= SAME_LEVEL_M
    ) {
      return Math.max(0, distance - half - WALKER_STOP_GAP_M);
    }
  }
  return Number.POSITIVE_INFINITY;
}

/**
 * Metres the car's centre may travel along its ribbon until it is level with (x, z), a point of
 * the street running along (hx, hz) within `half` of it; Infinity when its way does not pass
 * there. `oneWay` also wants the car to drive along (hx, hz), not against it.
 */
export function ribbonDistance(
  ribbon: Ribbon,
  travel: number,
  at: { x: number; z: number; hx: number; hz: number; half: number },
  oneWay: boolean,
): number {
  for (let k = Math.max(Math.floor(travel / RIBBON_STEP_M), ribbon.first); k < ribbon.end; k++) {
    const hx = ribbon.hx(k);
    const hz = ribbon.hz(k);
    const dx = at.x - ribbon.x(k);
    const dz = at.z - ribbon.z(k);
    const along = dx * hx + dz * hz;
    if (Math.abs(along) > RIBBON_STEP_M / 2 + 0.1 || Math.abs(dz * hx - dx * hz) > at.half)
      continue;
    const way = hx * at.hx + hz * at.hz;
    if ((oneWay ? way : Math.abs(way)) < ACROSS_COS) continue;
    return k * RIBBON_STEP_M - travel + along;
  }
  return Number.POSITIVE_INFINITY;
}

/** True while the walker is under the car or just in front of its bumper. */
export function inBumperZone(car: BumperCar, walker: ImpactPoint): boolean {
  const dx = walker.x - car.x;
  const dz = walker.z - car.z;
  // Nose points at −z locally, as in the drive yaw.
  const fx = -Math.sin(car.yaw);
  const fz = -Math.cos(car.yaw);
  const along = dx * fx + dz * fz;
  const side = dz * fx - dx * fz;
  return (
    along >= -car.length / 2 - WALKER_RADIUS_M &&
    along <= car.length / 2 + HOLD_AHEAD_M &&
    Math.abs(side) <= car.width / 2 + WALKER_RADIUS_M + KERB_MARGIN_M &&
    Math.abs(walker.y - car.y) <= SAME_LEVEL_M
  );
}

/**
 * Smallest share of a step at which the sweep touches the walker, or null if it never does.
 * `poseAt` writes the end of the partial step into `body.to`.
 */
export function contactShare(
  body: MovingBody,
  walker: ImpactPoint,
  poseAt: (share: number) => void,
): number | null {
  if (!hitsPerson(body, walker)) return null;
  let low = 0;
  let high = 1;
  for (let i = 0; i < CONTACT_HALVINGS; i++) {
    const middle = (low + high) / 2;
    poseAt(middle);
    if (hitsPerson(body, walker)) high = middle;
    else low = middle;
  }
  return high;
}
