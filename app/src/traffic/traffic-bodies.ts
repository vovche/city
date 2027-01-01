// Footprints on the road for one step: every traffic car, the player's car and cars left behind.
// Answers "how far can I drive along my ribbon before I touch something?". Pure; no allocation.
import { STANDING_MPS, type TrafficCar } from './traffic-car';
import { OVERHEAD_M } from './bridge-height';
import { cornerGap, CORNER_REACH_M } from './bus-clearance';
import { RIBBON_STEP_M, type Ribbon } from './traffic-ribbon';

/** Free room beside the car on either side, m. */
const SIDE_MARGIN_M = 0.3;
const LONG_HALF_M = 3;
const BUS_END_MARGIN_M = 1.15;
const BUS_SIDE_MARGIN_M = 0.1;
const SAME_APPROACH_COS = 0.55;
const APPROACH_M = 6;
/** Steps in which a driver tries to give way towards the kerb, m. */
const SHIFT_STEP_M = 0.4;
/** Road a slow car needs for every metre it moves sideways. */
const SHIFT_RUN = 2.6;
/** Bodies farther than this are not looked at, m. */
export const LOOK_AHEAD_M = 46;
/** Height a street may gain per metre: a car up the slope is no car on a bridge. */
const SLOPE = 0.15;

/** Anything a driver must not run into; nose at −z for yaw 0, as everywhere in the city. */
export interface RoadBody {
  x: number;
  /** Height; without it the body stands on every level. */
  y?: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
  /** Velocity, m/s; absent for a standing body. */
  vx?: number;
  vz?: number;
  /** Index of a stopped car holding up a bus as it turns. */
  giveWay?: number;
  /** Space a bus will back into on a three-point turn. */
  reversingInto?: RoadBody;
  /** Only a turning reservation. A driver already in it can clear it. */
  reservedBy?: RoadBody;
}

export interface BodyAhead {
  /** Slot of the nearest body on the way, −1 when the road is clear. */
  slot: number;
  /** Free road before it, m. */
  gap: number;
  /** Its speed along the way, m/s. */
  speed: number;
  /** How far to the right of the lane the car has to be to get past what stands in its way, m. */
  shift: number;
}

export class BodyTable {
  count = 0;
  readonly scheduled: (RoadBody | undefined)[] = [];
  readonly x: Float64Array;
  /** NaN where the height is unknown. */
  readonly y: Float64Array;
  readonly z: Float64Array;
  readonly hx: Float64Array;
  readonly hz: Float64Array;
  readonly halfLength: Float64Array;
  readonly halfWidth: Float64Array;
  readonly vx: Float64Array;
  readonly vz: Float64Array;
  /** 1 for what does not follow the lanes (the player, wrecks): drivers steer round it. */
  readonly loose: Uint8Array;

  /** Speed along the way of the body `gapTo` found, m/s. */
  private meetingSpeed = 0;
  private traffic: readonly TrafficCar[] = [];
  private readonly stopOwner: (TrafficCar | undefined)[] = [];

  addStop(line: RoadBody, owner: TrafficCar): void {
    if (this.count >= this.capacity) return;
    this.add(line);
    this.loose[this.count - 1] = 0;
    this.stopOwner[this.count - 1] = owner;
  }

  constructor(readonly capacity: number) {
    const column = (): Float64Array => new Float64Array(capacity);
    this.x = column();
    this.y = column();
    this.z = column();
    this.hx = column();
    this.hz = column();
    this.halfLength = column();
    this.halfWidth = column();
    this.vx = column();
    this.vz = column();
    this.loose = new Uint8Array(capacity);
  }

  set(slot: number, body: Readonly<RoadBody>): void {
    this.x[slot] = body.x;
    this.y[slot] = body.y ?? Number.NaN;
    this.z[slot] = body.z;
    this.hx[slot] = -Math.sin(body.yaw);
    this.hz[slot] = -Math.cos(body.yaw);
    this.halfLength[slot] = body.length / 2;
    this.halfWidth[slot] = body.width / 2;
    this.vx[slot] = body.vx ?? 0;
    this.vz[slot] = body.vz ?? 0;
  }

  private addParked = (body: RoadBody) => this.add(body);

  /** Same slot order as dispatch.update. Keep standing and parked cars visible as well. */
  fill(
    cars: readonly TrafficCar[],
    radius: number,
    player: RoadBody | null,
    transit: readonly RoadBody[] | undefined,
    parked: ((add: (body: RoadBody) => void) => void) | null,
  ) {
    this.traffic = cars;
    this.count = cars.length;
    for (let index = 0; index < cars.length; index++) {
      const car = cars[index]!;
      // A frozen car just beyond the simulation boundary still occupies its lane.
      if (car.absent || car.cameraDistance > radius + LOOK_AHEAD_M + car.length / 2) {
        this.empty(index);
        continue;
      }
      this.set(index, car);
      this.loose[index] = car.wrecked && car.active ? 1 : 0;
      if (!car.active) this.vx[index] = this.vz[index] = 0;
      else if (!car.wrecked && car.currentSpeed > STANDING_MPS) {
        this.vx[index] = this.hx[index]! * car.currentSpeed;
        this.vz[index] = this.hz[index]! * car.currentSpeed;
      }
    }
    if (player) this.add(player);
    if (transit) {
      for (const bus of transit) this.add(bus, false);
      for (const bus of transit) if (bus.reversingInto) this.add(bus.reversingInto, false);
    }
    parked?.(this.addParked);
  }

  /** An empty slot touches nothing. */
  empty(slot: number): void {
    this.x[slot] = Number.POSITIVE_INFINITY;
    this.vx[slot] = 0;
    this.vz[slot] = 0;
  }

  /** Appends a body after the traffic cars; ignored when the table is full. */
  add(body: Readonly<RoadBody>, loose = true): void {
    if (this.count >= this.capacity) return;
    this.stopOwner[this.count] = undefined;
    this.scheduled[this.count] = loose ? undefined : body;

    this.loose[this.count] = loose ? 1 : 0;
    this.set(this.count++, body);
    if (!loose) {
      this.halfLength[this.count - 1]! += BUS_END_MARGIN_M;
      this.halfWidth[this.count - 1]! += BUS_SIDE_MARGIN_M;
    }
  }

  /** Distance from a point to a footprint, m (0 inside). */
  distance(slot: number, x: number, z: number): number {
    const dx = x - this.x[slot]!;
    const dz = z - this.z[slot]!;
    const hx = this.hx[slot]!;
    const hz = this.hz[slot]!;
    const along = Math.max(Math.abs(dx * hx + dz * hz) - this.halfLength[slot]!, 0);
    const across = Math.max(Math.abs(dz * hx - dx * hz) - this.halfWidth[slot]!, 0);
    return Math.sqrt(along * along + across * across);
  }

  /** True when two footprints overlap (separating axis test). */
  overlap(a: number, b: number): boolean {
    return this.separated(a, b) === false && this.separated(b, a) === false;
  }

  private separated(a: number, b: number): boolean {
    const hx = this.hx[a]!;
    const hz = this.hz[a]!;
    const dx = this.x[b]! - this.x[a]!;
    const dz = this.z[b]! - this.z[a]!;
    const cos = Math.abs(hx * this.hx[b]! + hz * this.hz[b]!);
    const sin = Math.abs(hx * this.hz[b]! - hz * this.hx[b]!);
    const length = this.halfLength[b]!;
    const width = this.halfWidth[b]!;
    return (
      Math.abs(dx * hx + dz * hz) > this.halfLength[a]! + length * cos + width * sin ||
      Math.abs(dz * hx - dx * hz) > this.halfWidth[a]! + length * sin + width * cos
    );
  }

  /**
   * The nearest body in the way of car `self`, whose nose is `nose` metres along its ribbon and
   * which drives `shift` metres to the right of it.
   */
  ahead(self: number, ribbon: Ribbon, nose: number, shift: number, out: BodyAhead): void {
    out.slot = -1;
    out.gap = Number.POSITIVE_INFINITY;
    out.speed = 0;
    out.shift = 0;
    const { x: xs, z: zs, halfLength, count } = this;
    const ownX = xs[self]!;
    const ownZ = zs[self]!;
    for (let slot = 0; slot < count; slot++) {
      if (slot === self) continue;
      const dx = xs[slot]! - ownX;
      const near = LOOK_AHEAD_M + halfLength[slot]!;
      // Most bodies are out of range on the first axis alone, including empty slots.
      if (Math.abs(dx) >= near) continue;
      const dz = zs[slot]! - ownZ;
      const distanceSq = dx * dx + dz * dz;
      if (!(distanceSq < near * near)) continue;
      const rise = Math.abs(this.y[slot]! - this.y[self]!);
      if (rise > OVERHEAD_M && rise > OVERHEAD_M + SLOPE * Math.sqrt(distanceSq)) continue;
      if (this.stopOwner[slot] && this.stopOwner[slot] === this.traffic[self]) continue;
      const turn = this.scheduled[slot]?.reservedBy;
      if (turn) {
        if (this.overlap(self, slot)) continue;
        // A driver in the queue ahead of the bus must first be allowed out.
        const hx = -Math.sin(turn.yaw),
          hz = -Math.cos(turn.yaw);
        const x = ownX - turn.x,
          z = ownZ - turn.z;
        if (
          hx * this.hx[self]! + hz * this.hz[self]! > SAME_APPROACH_COS &&
          x * hx + z * hz > 0 &&
          Math.abs(x * hz - z * hx) < APPROACH_M
        )
          continue;
      }
      let gap = this.gapTo(self, ribbon, nose, shift, slot, out.gap);
      // The short route minibuses in the car pool also have a rear overhang.
      // Check their turning envelope against a waiting car, in both directions.
      const bus =
        this.scheduled[slot] ??
        (halfLength[self]! > LONG_HALF_M || halfLength[slot]! > LONG_HALF_M
          ? this.traffic[slot]
          : undefined);
      if (bus && distanceSq < CORNER_REACH_M ** 2) {
        const room = cornerGap(
          ribbon,
          nose,
          shift,
          2 * this.halfWidth[self]!,
          2 * halfLength[self]!,
          bus,
          distanceSq,
        );
        if (room < gap) {
          gap = room;
          this.meetingSpeed = 0;
        }
      }
      if (this.loose[slot] === 1) {
        const wanted = this.shiftPast(self, ribbon, nose, slot);
        out.shift = Math.max(out.shift, wanted);
        // With enough road left to move over, it is not in the way.
        if (wanted > 0 && gap > (wanted - shift) * SHIFT_RUN) gap = Number.POSITIVE_INFINITY;
      }
      if (gap >= out.gap) continue;
      out.slot = slot;
      out.gap = gap;
      out.speed = this.meetingSpeed;
    }
  }

  /** Smallest shift with which the whole car gets past a body; 0 when no shift is enough. */
  private shiftPast(self: number, ribbon: Ribbon, nose: number, slot: number): number {
    const reach = this.halfWidth[self]! + SIDE_MARGIN_M;
    const tail = nose - 2 * this.halfLength[self]!;
    let shift = 0;
    for (
      let k = Math.max(Math.floor(tail / RIBBON_STEP_M), ribbon.first);
      k < ribbon.end && k * RIBBON_STEP_M - nose < LOOK_AHEAD_M;
      k++
    ) {
      const x = ribbon.x(k);
      const z = ribbon.z(k);
      const rightX = -ribbon.hz(k);
      const rightZ = ribbon.hx(k);
      while (this.distance(slot, x + rightX * shift, z + rightZ * shift) < reach) {
        shift += SHIFT_STEP_M;
        if (shift > ribbon.room(k)) return 0;
      }
    }
    return shift;
  }

  /** Free road before the body in `slot`, Infinity when it is not in the way within `most`, m. */
  private gapTo(
    self: number,
    ribbon: Ribbon,
    nose: number,
    shift: number,
    slot: number,
    most: number,
  ): number {
    const reach = this.halfWidth[self]! + SIDE_MARGIN_M;
    let before = reach + RIBBON_STEP_M;
    for (let k = Math.max(Math.ceil(nose / RIBBON_STEP_M), ribbon.first); k < ribbon.end; k++) {
      const free = k * RIBBON_STEP_M - nose;
      if (free - RIBBON_STEP_M > Math.min(most, LOOK_AHEAD_M)) break;
      const hx = ribbon.hx(k);
      const hz = ribbon.hz(k);
      const distance = this.distance(slot, ribbon.x(k) - hz * shift, ribbon.z(k) + hx * shift);
      if (distance >= reach) {
        before = distance;
        // The way cannot come closer faster than it is long; the shifted way in a bend is a
        // little longer than the lane, hence the spare step.
        k += Math.max(0, Math.floor((distance - reach) / RIBBON_STEP_M) - (shift > 0 ? 2 : 1));
        continue;
      }
      // Contact lies between this point and the one before it.
      const share = Math.min(Math.max((before - reach) / (before - distance), 0), 1);
      this.meetingSpeed = Math.max(this.vx[slot]! * hx + this.vz[slot]! * hz, 0);
      return Math.max(free - RIBBON_STEP_M * (1 - share), 0);
    }
    return Number.POSITIVE_INFINITY;
  }
}
