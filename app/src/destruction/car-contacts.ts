// The driven car against other cars: momentum goes both ways, the other car is shoved and spins.
// Slow touches of a traffic car only block, as a wall that moves with it.
import { OVERHEAD_M } from '../traffic/bridge-height';
import { boxFromPose, type CityCollision, type GroundBox } from '../drive/city-collision';
import type { MovingBody } from '../drive/impact-geometry';
import { boxContact, createContact } from './box-contact';
import type { DrivenBody } from './driven-body';
import { moveBody } from './driven-body';
import {
  carMass,
  closingSpeed,
  exchangeMomentum,
  onBody,
  setMass,
  type CrashBody,
} from './impulse';
import { damageOf, hurt, type CarSource, type ShovedCar, type ShovedCars } from './shoved-cars';

/** A tap below this leaves a driven traffic car in its lane, m/s: only a real crash ends its trip. */
const TRAFFIC_CRASH_MPS = 4;
/** A wreck without a driver gives way from here on, m/s. */
const WRECK_SHOVE_MPS = 1.5;
/** Slower than this a touch makes no sound, m/s. */
const KNOCK_MPS = 1.5;
/** After its driver lost it a car gives way to any push for this long, s. */
const TRAFFIC_LOOSE_S = 6;
/** Slower than this a car without a driver stands like a wall, m/s. */
const SHOVE_MPS = 0.4;
/** The driven car feels this share of a blow: the player keeps driving. */
const PLAYER_SHARE = 0.7;
/** The other car turns this much more than it would: a hit must be fun to look at. */
const SPIN_SHOW = 2;
/** Traffic cars are asked for this much further than the contact reaches: half a bus and more, m. */
const NEAR_TRAFFIC_M = 10;
/** A longer jump between two frames is a respawn, not a speed, m/s. */
const MAX_TRAFFIC_MPS = 45;

export interface TrafficHit {
  vx: number;
  vz: number;
  spin: number;
  damage: number;
  /** Middle of the blow in car axes, m. */
  dentX?: number;
  dentZ?: number;
}

/** The part of the city traffic a crash needs. */
export interface CrashTraffic {
  forEachNearbyCar(x: number, z: number, radius: number, visit: (body: MovingBody) => void): void;
  /** The car leaves its lane and slides; without it traffic cars are walls. */
  crash?(index: number, hit: TrafficHit): void;
}

export interface CarHit {
  x: number;
  z: number;
  /** Closing speed, m/s. */
  closing: number;
  damage: number;
}

export interface CarContactsOptions {
  collision: CityCollision;
  shoved: ShovedCars;
  traffic(): CrashTraffic | null;
  /** Height of the driven car: the traffic of a bridge overhead does not touch it. */
  level?(): number;
  onHit(hit: CarHit): void;
}

interface Target {
  source: CarSource | 'traffic';
  id: number;
  body: CrashBody;
  box: Readonly<GroundBox>;
  length: number;
  width: number;
  wrecked?: boolean;
}

export interface CarContacts {
  begin(x: number, z: number, reach: number): void;
  resolve(me: DrivenBody, dt: number): void;
  /** Hands the traffic cars their new speed. `dt` is the time of the whole frame. */
  end(): void;
  /**
   * The traffic is about to move for `dt`, after the driven car did, maybe in several steps. Its
   * cars tell only where they were and are.
   */
  tick(dt: number): void;
  /**
   * A shoved car against the traffic; the speed they met with, null without a contact. Once per
   * frame and before `tick`: the poses of the traffic do not change in between.
   */
  slideInto(car: ShovedCar): number | null;
}

const createBody = (): CrashBody => ({
  x: 0,
  z: 0,
  vx: 0,
  vz: 0,
  spin: 0,
  invMass: 0,
  invInertia: 0,
});

export function createCarContacts(options: CarContactsOptions): CarContacts {
  const { collision, shoved } = options;
  const contact = createContact();
  const hit: CarHit = { x: 0, z: 0, closing: 0, damage: 0 };
  const targets: Target[] = [];
  /** Traffic cars without control: index → seconds left. */
  const loose = new Map<number, number>();
  /** Damage dealt to traffic cars during this frame, and where on their bodywork. */
  const crashed = new Map<Target, { damage: number; at: { x: number; z: number } }>();
  /** What crashed cars got since the traffic moved last: their poses do not show it yet. */
  const given = new Map<number, { vx: number; vz: number; spin: number }>();
  let trafficDt = 1 / 60;

  const readTraffic = (car: MovingBody, index: number): Target => {
    const { from, to, length, width } = car;
    const body = createBody();
    setMass(body, carMass(length, width), length, width);
    body.x = to.x;
    body.z = to.z;
    const vx = (to.x - from.x) / trafficDt;
    const vz = (to.z - from.z) / trafficDt;
    const known = given.get(index);
    if (known) Object.assign(body, known);
    else if (Math.hypot(vx, vz) < MAX_TRAFFIC_MPS) {
      const turn = to.yaw - from.yaw;
      body.vx = vx;
      body.vz = vz;
      body.spin = Math.atan2(Math.sin(turn), Math.cos(turn)) / trafficDt;
    }
    const box = boxFromPose(to.x, to.z, to.yaw, length / 2, width / 2);
    return { source: 'traffic', id: index, body, box, length, width, wrecked: car.wrecked };
  };
  const givesWay = (index: number, wrecked: boolean | undefined, closing: number): boolean =>
    closing > (wrecked ? WRECK_SHOVE_MPS : TRAFFIC_CRASH_MPS) || (closing > 0 && loose.has(index));
  const addTraffic = (car: MovingBody): void => {
    const level = options.level?.() ?? car.to.y;
    if (car.index !== undefined && Math.abs(car.to.y - level) < OVERHEAD_M)
      targets.push(readTraffic(car, car.index));
  };

  let sliding: ShovedCar | null = null;
  let met: number | null = null;
  const slideIntoOne = (car: MovingBody): void => {
    const { index, to, length } = car;
    if (!sliding || index === undefined) return;
    if (Math.abs(to.y - sliding.sweep.to.y) >= OVERHEAD_M) return;
    if (Math.hypot(to.x - sliding.x, to.z - sliding.z) > sliding.length + length) return;
    const { body, box } = readTraffic(car, index);
    const { vx, vz } = body;
    if (!boxContact(sliding.box, box, sliding.vx - vx, sliding.vz - vz, contact)) return;
    const closing = closingSpeed(sliding, body, contact);
    const traffic = options.traffic();
    const gives = !!traffic?.crash && givesWay(index, car.wrecked, closing);
    if (!gives) body.invMass = body.invInertia = 0;
    exchangeMomentum(sliding, body, contact);
    met = Math.max(met ?? 0, closing);
    if (gives) {
      const at = onBody(box, contact.x, contact.z);
      const speed = { vx: body.vx, vz: body.vz, spin: body.spin };
      traffic!.crash!(index, { ...speed, damage: damageOf(closing), dentX: at.x, dentZ: at.z });
      given.set(index, speed);
      loose.set(index, TRAFFIC_LOOSE_S);
    }
    hurt(sliding, closing, contact.x, contact.z);
    sliding.x += contact.nx * contact.depth;
    sliding.z += contact.nz * contact.depth;
  };

  /** Pushes the player out of a car that does not give way; 0 when they only part. */
  const block = (me: DrivenBody, body: CrashBody): number => {
    const { invMass, invInertia } = body;
    body.invMass = body.invInertia = 0;
    const closing = exchangeMomentum(me, body, contact);
    body.invMass = invMass;
    body.invInertia = invInertia;
    moveBody(me, me.x + contact.nx * contact.depth, me.z + contact.nz * contact.depth);
    return closing;
  };

  /** Momentum for two cars that both give way; the player gets off lightly. */
  const collide = (me: DrivenBody, other: CrashBody): void => {
    const { vx, vz, spin } = me;
    const turning = other.spin;
    exchangeMomentum(me, other, contact);
    other.spin = turning + (other.spin - turning) * SPIN_SHOW;
    me.vx = vx + (me.vx - vx) * PLAYER_SHARE;
    me.vz = vz + (me.vz - vz) * PLAYER_SHARE;
    me.spin = spin + (me.spin - spin) * PLAYER_SHARE;
  };

  const report = (closing: number): void => {
    hit.x = contact.x;
    hit.z = contact.z;
    hit.closing = closing;
    hit.damage = damageOf(closing);
    options.onHit(hit);
  };

  const meetTraffic = (me: DrivenBody, target: Target): void => {
    const { id, body } = target;
    const closing = closingSpeed(me, body, contact);
    const gives =
      !!options.traffic()?.crash && (givesWay(id, target.wrecked, closing) || crashed.has(target));
    if (!gives) {
      const stopped = block(me, body);
      if (stopped > KNOCK_MPS) report(stopped);
      return;
    }
    collide(me, body);
    moveBody(me, me.x + contact.nx * contact.depth, me.z + contact.nz * contact.depth);
    loose.set(id, TRAFFIC_LOOSE_S);
    const known = crashed.get(target);
    const damage = damageOf(closing);
    if (!known || known.damage < damage)
      crashed.set(target, { damage, at: onBody(target.box, contact.x, contact.z) });
    report(closing);
  };

  const meetParked = (me: DrivenBody, target: Target & { source: CarSource }): void => {
    const closing = closingSpeed(me, target.body, contact);
    if (closing < SHOVE_MPS && !shoved.get(target.source, target.id)?.moving) {
      block(me, target.body);
      return;
    }
    const car = shoved.wake(target.source, target.id, target.box);
    collide(me, car);
    const half = contact.depth / 2;
    moveBody(me, me.x + contact.nx * half, me.z + contact.nz * half);
    car.x -= contact.nx * half;
    car.z -= contact.nz * half;
    car.box.cx = car.x;
    car.box.cz = car.z;
    hurt(car, closing, contact.x, contact.z);
    car.dirty = true;
    target.body = car;
    target.box = car.box;
    report(closing);
  };

  return {
    slideInto(car) {
      sliding = car;
      met = null;
      options.traffic()?.forEachNearbyCar(car.x, car.z, car.length + NEAR_TRAFFIC_M, slideIntoOne);
      return met;
    },
    tick(dt) {
      if (dt > 0) trafficDt = dt;
      given.clear();
      for (const [index, left] of loose)
        if (left > dt) loose.set(index, left - dt);
        else loose.delete(index);
    },
    begin(x, z, reach) {
      targets.length = 0;
      collision.forEachCar(x, z, reach + 4, (source, id, box) => {
        const known = shoved.get(source, id);
        const length = box.hu * 2;
        const width = box.hv * 2;
        let body: CrashBody | undefined = known;
        if (!body) {
          body = createBody();
          body.x = box.cx;
          body.z = box.cz;
          setMass(body, carMass(length, width), length, width);
        }
        targets.push({ source, id, body, box: known?.box ?? box, length, width });
      });
      options.traffic()?.forEachNearbyCar(x, z, reach + NEAR_TRAFFIC_M, addTraffic);
    },
    resolve(me, dt) {
      for (const target of targets) {
        const { body, box } = target;
        if (target.source === 'traffic') {
          // Rows of the traffic stand still during the frame: carry them on with their speed.
          const own = box as GroundBox;
          own.cx = body.x += body.vx * dt;
          own.cz = body.z += body.vz * dt;
        }
        const far = me.length + target.length;
        if (Math.abs(me.x - box.cx) > far || Math.abs(me.z - box.cz) > far) continue;
        if (!boxContact(me.box, box, me.vx - body.vx, me.vz - body.vz, contact)) continue;
        if (target.source === 'traffic') meetTraffic(me, target);
        else meetParked(me, target as Target & { source: CarSource });
      }
    },
    end() {
      const traffic = options.traffic();
      for (const [{ id, body }, { damage, at }] of crashed) {
        const { vx, vz, spin } = body;
        traffic?.crash?.(id, { vx, vz, spin, damage, dentX: at.x, dentZ: at.z });
        given.set(id, { vx, vz, spin });
      }
      crashed.clear();
    },
  };
}
