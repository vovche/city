// Parked and left cars that were hit: they slide, spin, bump into walls and each other, stay dented
// where they stopped, and go home once nobody looks. No Babylon: the owner draws them.
import type { CarDamage } from '../drive/car-bodies';
import {
  boxFromPose,
  type CarVisitor,
  type CityCollision,
  type GroundBox,
} from '../drive/city-collision';
import type { MovingBody } from '../drive/impact-geometry';
import { boxContact, createContact } from './box-contact';
import { carMass, exchangeMomentum, onBody, setMass, type CrashBody } from './impulse';
import { slideCar } from './slide';

/** A shoved car goes home after resting this long, s, and this far from the player, m. */
const HOME_AFTER_S = 40;
const HOME_DISTANCE_M = 45;
/** Damage by the closing speed: nothing below the first, a wreck at the second, m/s. */
const DAMAGE_FROM_MPS = 1.5;
const WRECK_MPS = 24;
/** Speed at which a car counts as moving for the people around, m/s. */
const DANGEROUS_MPS = 0.5;

export type CarSource = 'parked' | 'left';

export interface ShovedCar extends CrashBody {
  readonly source: CarSource;
  readonly id: number;
  yaw: number;
  readonly length: number;
  readonly width: number;
  box: GroundBox;
  /** 0 = new, 1 = wrecked. */
  damage: number;
  /** Middle of the last blow in car axes, m. */
  dent: { x: number; z: number };
  readonly home: { x: number; z: number; yaw: number };
  /** The place it takes at home. */
  readonly homeBox: Readonly<GroundBox>;
  moving: boolean;
  /** Seconds at rest. */
  rested: number;
  /** Has to be drawn at a new pose. */
  dirty: boolean;
  readonly sweep: MovingBody;
}

/** Damage one blow does, 0…1. */
export const damageOf = (closing: number): number =>
  Math.min(1, Math.max(0, (closing - DAMAGE_FROM_MPS) / (WRECK_MPS - DAMAGE_FROM_MPS)));

/** A blow at (x, z) in the world. One too weak for damage leaves the dent where it is. */
export function hurt(car: ShovedCar, closing: number, x: number, z: number): void {
  const damage = damageOf(closing);
  if (damage <= 0) return;
  car.damage = Math.min(1, car.damage + damage);
  car.dent = onBody(car.box, x, z);
}

export interface ShovedCarsOptions {
  collision: CityCollision;
  draw(car: ShovedCar): void;
  /** Height of whoever is near: a bridge far above is not where the car stands. */
  level?(): number;
  /** The car slid a little further. */
  onSlide?(car: ShovedCar): void;
  /** Two cars met, or a car met a wall, at (x, z). */
  onKnock(x: number, z: number, closing: number): void;
  /** True while the player could see the place. */
  inView(x: number, z: number): boolean;
  /** The damage a car the player left has already. */
  damageOfCar?(id: number): CarDamage | null;
  /** Pushes a sliding car out of the traffic; the speed they met with, null without a contact. */
  meetTraffic?(car: ShovedCar): number | null;
}

export interface ShovedCars {
  /** The moving record of a car; the first call makes one from its box. */
  wake(source: CarSource, id: number, box: Readonly<GroundBox>): ShovedCar;
  get(source: CarSource, id: number): ShovedCar | undefined;
  update(dt: number, player: { x: number; z: number } | null): void;
  forEachMoving(visit: (body: MovingBody) => void): void;
  /** Package cars that are not where they were parked, moving or not. */
  forEachDisplaced(visit: (car: Readonly<ShovedCar>) => void): void;
  clear(): void;
}

const CAR_HEIGHT_M = 1.5;
const keyOf = (source: CarSource, id: number): number => (source === 'parked' ? id : -1 - id);

export function createShovedCars(options: ShovedCarsOptions): ShovedCars {
  const { collision } = options;
  const cars = new Map<number, ShovedCar>();
  const contact = createContact();
  const around: { source: CarSource; id: number; box: Readonly<GroundBox> }[] = [];

  const settle = (car: ShovedCar): void => {
    const { x, z, yaw, length, width } = car;
    car.box = boxFromPose(x, z, yaw, length / 2, width / 2);
    if (car.source === 'parked') collision.moveParked(car.id, x, z, yaw);
    else collision.setRuntime(car.id, car.box);
    car.dirty = true;
  };

  const wake: ShovedCars['wake'] = (source, id, box) => {
    let car = cars.get(keyOf(source, id));
    if (!car) {
      const yaw = Math.atan2(-box.ux, -box.uz);
      const length = box.hu * 2;
      const width = box.hv * 2;
      const pose = {
        x: box.cx,
        y: collision.walkHeight(box.cx, box.cz, options.level?.()),
        z: box.cz,
        yaw,
      };
      const before = source === 'left' ? options.damageOfCar?.(id) : null;
      car = {
        source,
        id,
        x: box.cx,
        z: box.cz,
        yaw,
        vx: 0,
        vz: 0,
        spin: 0,
        invMass: 0,
        invInertia: 0,
        length,
        width,
        box: { ...box },
        damage: before?.amount ?? 0,
        dent: { x: before?.x ?? 0, z: before?.z ?? 0 },
        home: { x: box.cx, z: box.cz, yaw },
        homeBox: { ...box },
        moving: true,
        rested: 0,
        dirty: false,
        sweep: { from: { ...pose }, to: { ...pose }, length, width, height: CAR_HEIGHT_M },
      };
      setMass(car, carMass(length, width), length, width);
      cars.set(keyOf(source, id), car);
    }
    car.moving = true;
    car.rested = 0;
    return car;
  };

  /** The car was boarded: it is somebody else's now. */
  const gone = (car: ShovedCar): boolean =>
    car.source === 'parked' ? collision.isParkedTaken(car.id) : !collision.runtime(car.id);

  const hitCars = (car: ShovedCar): void => {
    around.length = 0;
    collision.forEachCar(car.x, car.z, car.length, (source, id, box) => {
      if (source !== car.source || id !== car.id) around.push({ source, id, box });
    });
    for (const { source, id, box } of around) {
      const known = cars.get(keyOf(source, id));
      const vx = car.vx - (known?.vx ?? 0);
      const vz = car.vz - (known?.vz ?? 0);
      if (!boxContact(car.box, box, vx, vz, contact)) continue;
      const other = wake(source, id, box);
      const closing = exchangeMomentum(car, other, contact);
      for (const [one, side] of [
        [car, 0.5],
        [other, -0.5],
      ] as const) {
        hurt(one, closing, contact.x, contact.z);
        one.x += contact.nx * contact.depth * side;
        one.z += contact.nz * contact.depth * side;
        settle(one);
      }
      options.onKnock(contact.x, contact.z, closing);
    }
  };

  const slide = (car: ShovedCar, dt: number): void => {
    const moving = slideCar(car, dt, collision, wallHit => {
      if (wallHit > 0) options.onKnock(car.x, car.z, wallHit);
      settle(car);
      hitCars(car);
      options.onSlide?.(car);
    });
    // Two cars that still touched push each other on, also in the step one of them stopped.
    car.moving = moving || Math.hypot(car.vx, car.vz) > 0;
    if (!car.moving) return;
    const met = options.meetTraffic?.(car) ?? null;
    if (met === null) return;
    settle(car);
    if (met > 0) options.onKnock(car.x, car.z, met);
  };

  const goHome = (car: ShovedCar): void => {
    Object.assign(car, car.home, { damage: 0 });
    settle(car);
    options.draw(car);
    cars.delete(keyOf(car.source, car.id));
  };

  let homing: ShovedCar | null = null;
  let homeTaken = false;
  const checkLeftCar: CarVisitor = (source, _id, box) => {
    if (homeTaken || !homing || source !== 'left') return;
    homeTaken = boxContact(homing.homeBox, box, 0, 0, contact);
  };
  /**
   * Another car stands where this one was parked. Rows of the map that overlap are no reason to
   * stay away: only cars that moved or were left there count.
   */
  const isHomeTaken = (car: ShovedCar): boolean => {
    homing = car;
    homeTaken = false;
    collision.forEachCar(car.home.x, car.home.z, car.length, checkLeftCar);
    for (const other of cars.values()) {
      if (homeTaken) return true;
      if (other === car || other.source !== 'parked') continue;
      homeTaken = boxContact(car.homeBox, other.box, 0, 0, contact);
    }
    return homeTaken;
  };

  const mayGoHome = (car: ShovedCar, player: { x: number; z: number } | null): boolean => {
    const { home } = car;
    for (const place of [car, home]) {
      if (options.inView(place.x, place.z)) return false;
      if (player && Math.hypot(player.x - place.x, player.z - place.z) < HOME_DISTANCE_M)
        return false;
    }
    // A left car has no home but the place where it stands.
    return car.source === 'left' || !isHomeTaken(car);
  };

  return {
    wake,
    get: (source, id) => cars.get(keyOf(source, id)),
    update(dt, player) {
      for (const [key, car] of cars) {
        if (gone(car)) {
          cars.delete(key);
          continue;
        }
        const { from, to } = car.sweep;
        Object.assign(from, to);
        if (car.moving) {
          slide(car, dt);
          to.y = collision.walkHeight(car.x, car.z, from.y);
        } else car.rested += dt;
        to.x = car.x;
        to.z = car.z;
        to.yaw = car.yaw;
        if (car.dirty) options.draw(car);
        car.dirty = false;
        if (car.rested < HOME_AFTER_S || !mayGoHome(car, player)) continue;
        // A left car has no other home: it is only as good as new again.
        if (car.source === 'left') Object.assign(car.home, { x: car.x, z: car.z, yaw: car.yaw });
        goHome(car);
      }
    },
    forEachMoving(visit) {
      for (const { moving, vx, vz, sweep } of cars.values())
        if (moving && Math.hypot(vx, vz) > DANGEROUS_MPS) visit(sweep);
    },
    forEachDisplaced(visit) {
      for (const car of cars.values()) if (car.source === 'parked') visit(car);
    },
    clear: () => cars.clear(),
  };
}
