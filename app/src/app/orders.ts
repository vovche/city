// Work for hire in the running game: the player takes an order (J), fetches the client, carries
// them to their street and is paid. The rules and the prices are in game/orders.ts.
import { foodById } from '../game/economy';
import { extractCityPlaces } from '../drive/city-places';
import { toCar, toWorld } from '../drive/car-entry';
import { orderStops } from '../drive/order-stops';
import { createStreetLocator } from '../drive/street-locator';
import {
  COURIER_NAME,
  offerOrders,
  OFFERS,
  shakeTrip,
  takeOrder,
  TARIFFS,
  tipNow,
  type Order,
  type OrderKind,
  type Stop,
  type Trip,
} from '../game/orders';
import type { Riddle } from '../game/riddles';
import { priceRiddle, sightStops, touristOrder } from '../game/tourist';
import { riderId, type Guest } from '../render/pedestrian-guests';
import type { PedestrianSurface } from '../render/pedestrian-surface';
import { carRenderer } from '../traffic/car-renderer';
import { isTextField } from '../ui/escape';
import { createOrdersPanel } from '../ui/food-panels';
import { createOrdersHud } from '../ui/orders-hud';
import { createTouristPanel } from '../ui/tourist-panel';
import type { Waypoint } from '../ui/waypoint';
import { drivenSize } from './driving';
import { MACHINES } from './vending';
import type { Session } from './session';

/** The client comes to a car that stands this near the stop, m, slower than this, m/s. */
const HAIL_M = 16;
const STANDING_MPS = 0.6;
const WALK_MPS = 1.7;
/** The client stands on the pavement once the car is this near, m. */
const APPEAR_M = 130;
/** Room beside the car for the client, m, and how near the door they get in. */
const DOOR_M = 0.45;
/** The doors behind the driver and the front passenger, m back from the middle. */
const REAR_DOOR_M = 0.6;
const REACH_M = 0.3;
/** A pothole worth a word, 0…1, and the silence between two words, s. */
const OUCH = 0.35;
const QUIET_S = 9;
/** From here on the client pays with a smile. */
const HAPPY = 0.6;
/** Farther in one frame is a jump over the map, m. */
const JUMP_M = 40;
/** The courier's food comes from a machine this near the stop, m, and is loaded for so long, s. */
const KITCHEN_M = 40;
const LOADING_S = 1.5;
/** A client left in the car waits while the driver is no farther than this, m. */
const PATIENCE_M = 60;

export interface Orders {
  /** Once a frame of the game being played. */
  update(dt: number): void;
  /** The driven car fell into a hole (0…1) or hit something (m/s). */
  shake(what: 'hole' | 'crash', force: number): void;
  /** Where to drive now; null without an order. */
  target(): Waypoint | null;
  icon(): string;
  /** An order is taken and not finished. */
  busy(): boolean;
  /** The scenario is switched off: its order ends without pay. */
  cancel(kind: OrderKind): void;
}

interface Walker {
  x: number;
  z: number;
  yaw: number;
  /** Seconds of the clip that shows them. */
  timeS: number;
  body: Guest | null;
}

export function createOrders(s: Session): Orders {
  let stops: Stop[] | null = null;
  /** The stops beside a food machine. */
  let kitchens: Stop[] = [];
  /** The stops where a tourist may want to go. */
  let sights: ReturnType<typeof sightStops> = new Map();
  let trip: Trip | null = null;
  /** The client on the pavement. */
  let walker: Walker | null = null;
  /** The car with the client, and where it was a frame ago. */
  let car: { mesh: NonNullable<Session['drivenCar']>['mesh']; x: number; z: number } | null = null;
  let quietS = 0;
  let loadedS = 0;
  /** A tourist is talking: the car stands and nothing goes on until the window is closed. */
  let talking = false;

  const findStops = (): Stop[] => {
    if (stops) return stops;
    const { surface, collision, worldSource } = s;
    if (!surface || !collision) return [];
    const streets = createStreetLocator({ streets: surface.streets ?? [] });
    const landmarks = worldSource
      ? extractCityPlaces(worldSource.json).filter(place => place.category === 'landmark')
      : [];
    stops = orderStops(surface as PedestrianSurface, {
      street: streets.nearest,
      free: (x, z) => collision.isClear(x, z, 0.5) && s.water?.surfaceAt(x, z) == null,
      landmarks,
    });
    sights = sightStops(landmarks, stops);
    kitchens = stops.filter(stop =>
      MACHINES.some(m => Math.hypot(m.x - stop.x, m.z - stop.z) < KITCHEN_M),
    );
    return stops;
  };

  const iconOf = ({ kind, client }: Order): string =>
    foodById(client.food ?? '')?.icon ?? TARIFFS[kind].icon;
  const riderOf = ({ client }: Order): number => riderId(...client.look);
  const seat = (rider?: number): void => {
    const body = car && carRenderer(s.scene).bodyOf?.(car.mesh);
    if (!body) return;
    if (rider === undefined) delete body.rider;
    else body.rider = rider;
  };
  /** The order is over, one way or another. */
  const finish = (line?: string): void => {
    walker?.body?.release(null, false);
    seat();
    walker = car = trip = null;
    talking = false;
    speech.close();
    loadedS = 0;
    hud.show(null);
    if (line) hud.say(line);
  };

  const hud = createOrdersHud(TARIFFS.taxi.icon, () => toggle());
  const speech = createTouristPanel({
    onOpen: () => s.setKeyboardOwner('orders', true),
    onClose: () => s.setKeyboardOwner('orders', false),
  });
  const panel = createOrdersPanel({
    onTake(order) {
      trip = takeOrder(order);
      panel.close();
    },
    onDrop() {
      finish();
      panel.close();
    },
    onOpen: () => s.setKeyboardOwner('orders', true),
    onClose: () => s.setKeyboardOwner('orders', false),
  });
  const kinds = (): (typeof OFFERS)[number][] => OFFERS.filter(kind => s.scenarios[kind]);
  const toggle = (): void => {
    if (panel.isOpen) return panel.close();
    if (!kinds().length || s.exam?.active()) return;
    if (!s.driveActive || !s.drive || s.editor || s.keyboardOwned() || s.law?.detained()) return;
    panel.open();
    if (trip) return panel.show({ trip, offers: [] });
    const at = s.drive.pose();
    const offers = offerOrders(findStops(), kitchens, at, Math.random, kinds());
    const tourist = s.scenarios.tourist && touristOrder(findStops(), sights, at, Math.random);
    panel.show({ trip, offers: tourist ? [tourist, ...offers] : offers });
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyJ' || event.repeat || isTextField(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    toggle();
  };
  addEventListener('keydown', onKeyDown);
  s.onDispose(() => {
    removeEventListener('keydown', onKeyDown);
    panel.dispose();
    speech.dispose();
    hud.dispose();
  });

  const place = (): Stop | null =>
    trip && (trip.stage === 'fetch' ? trip.order.from : trip.order.to);

  /** The driven car if it stands at the stop. */
  const standing = (stop: Stop): boolean => {
    const pose = s.driveActive ? s.drive?.pose() : null;
    return (
      !!pose &&
      Math.abs(pose.speed) < STANDING_MPS &&
      Math.hypot(pose.x - stop.x, pose.z - stop.z) < HAIL_M
    );
  };
  /** Beside the car, on the side of the pavement: nobody walks through the body. */
  const doorAt = ({ waitX, waitZ }: Stop): { x: number; z: number } => {
    const car = s.drive!.pose();
    const right = toCar(car, { x: waitX, z: waitZ }).x > 0;
    const off = drivenSize(s).width / 2 + DOOR_M;
    return toWorld(car, { x: right ? off : -off, z: REAR_DOOR_M });
  };

  /** The client waits, waves, and walks to the car when it stands; true = at the door. */
  const meet = (order: Order, stop: Stop, dt: number): boolean => {
    const pose = s.driveActive ? s.drive!.pose() : null;
    if (!walker) {
      if (!pose || Math.hypot(pose.x - stop.x, pose.z - stop.z) > APPEAR_M) return false;
      const yaw = Math.atan2(stop.waitX - stop.x, stop.waitZ - stop.z);
      const body = s.pedestrians?.addDriver(riderOf(order), stop.waitX, stop.waitZ) ?? null;
      walker = { x: stop.waitX, z: stop.waitZ, yaw, timeS: 0, body };
    }
    const called = standing(stop);
    const goal = called ? doorAt(stop) : { x: stop.waitX, z: stop.waitZ };
    const dx = goal.x - walker.x;
    const dz = goal.z - walker.z;
    const far = Math.hypot(dx, dz);
    const there = far < REACH_M;
    walker.timeS += dt;
    if (!there) {
      const step = Math.min(far, WALK_MPS * dt);
      walker.x += (dx / far) * step;
      walker.z += (dz / far) * step;
      walker.yaw = Math.atan2(-dx, -dz);
    } else if (pose) walker.yaw = Math.atan2(walker.x - pose.x, walker.z - pose.z);
    const { x, z, yaw, timeS, body } = walker;
    const y = s.surfaceIndex.heightAt(x, z) ?? s.collision!.walkHeight(x, z);
    body?.hold({ x, y, z, yaw }, there ? 'wave' : 'walk', timeS);
    return there && called;
  };

  /** The tourist says it all, one window after another; the pay for understanding is kept. */
  const talk = (current: Trip, [first, ...rest]: readonly Riddle[], then: () => void): void => {
    talking = first !== undefined;
    if (!first) return then();
    speech.ask(current.order.client.name, first, bonus => {
      current.bonus += bonus;
      talk(current, rest, then);
    });
  };

  const board = (current: Trip): void => {
    walker?.body?.remove?.();
    walker = null;
    const { x, z } = s.drive!.pose();
    car = { mesh: s.drivenCar!.mesh, x, z };
    const { order } = current;
    if (order.kind !== 'courier') seat(riderOf(order));
    talk(current, order.riddles ?? [], () => {
      current.stage = 'carry';
      hud.say(order.client.hello);
      quietS = QUIET_S;
    });
  };

  /** The food is handed into the car that stands at the machine. */
  const load = (stop: Stop, dt: number): boolean => {
    loadedS = standing(stop) ? loadedS + dt : 0;
    return loadedS >= LOADING_S;
  };

  /** Why the client or the food is not in the car any more; null while they are. */
  const lost = (): string | null => {
    if (!car) return null;
    if (s.sinking?.active() || s.impacts.kind() || s.law?.detained())
      return 'Клієнт вирішив, що далі піде пішки.';
    if (!s.driveActive) {
      const at = s.heliActive ? s.helicopter?.pose() : s.walker?.get();
      const left = !at || Math.hypot(at.x - car.x, at.z - car.z) > PATIENCE_M;
      return left ? 'Клієнт не дочекався водія.' : null;
    }
    if (s.drivenCar?.mesh !== car.mesh) return 'Клієнт лишився в тій машині.';
    const { x, z } = s.drive!.pose();
    const jumped = Math.hypot(x - car.x, z - car.z) > JUMP_M;
    car.x = x;
    car.z = z;
    return jumped ? 'Телепорт клієнт не замовляв.' : null;
  };

  /** The client is on the pavement again and goes their way. */
  const stepOut = (order: Order): void => {
    const at = doorAt(order.to);
    const yaw = Math.atan2(at.x - order.to.waitX, at.z - order.to.waitZ);
    const body = s.pedestrians?.addDriver(riderOf(order), at.x, at.z);
    const y = s.surfaceIndex.heightAt(at.x, at.z) ?? s.collision!.walkHeight(at.x, at.z);
    body?.hold({ ...at, y, yaw }, 'idle', 0);
    body?.release(null, false);
  };

  const pay = (current: Trip): void => {
    const { order, mood } = current;
    const sum = order.fare + tipNow(current);
    if (order.kind !== 'courier') stepOut(order);
    s.economy?.earn(sum);
    const { happy, sour } = order.client;
    finish(`+${sum} ₴ · ${mood >= HAPPY ? happy : sour}`);
  };

  return {
    cancel(kind) {
      panel.close();
      if (trip?.order.kind === kind) finish('Замовлення скасовано.');
    },
    icon: () => (trip ? iconOf(trip.order) : TARIFFS.taxi.icon),
    busy: () => trip !== null,
    target() {
      const stop = place();
      if (!trip || !stop) return null;
      const start = trip.order.kind === 'courier' ? COURIER_NAME : trip.order.client.name;
      const label = trip.stage === 'fetch' ? start : stop.name;
      return { x: stop.x, z: stop.z, label };
    },
    shake(what, force) {
      if (trip?.stage !== 'carry') return;
      shakeTrip(trip, what, force);
      if (quietS > 0 || (what === 'hole' && force < OUCH)) return;
      hud.say(trip.order.client.ouch);
      quietS = QUIET_S;
    },
    update(dt) {
      quietS = Math.max(0, quietS - dt);
      const hiring = s.scenarios.taxi || s.scenarios.courier;
      const free = s.driveActive && hiring && !s.exam?.active();
      hud.setVisible(s.walk && !s.editor && (trip !== null || free));
      if (!trip) return hud.show(null);
      const reason = lost();
      const { order, mood } = trip;
      const taxi = order.kind !== 'courier';
      if (reason) return finish(taxi ? reason : 'Замовлення не доїхало.');
      if (talking) {
        // The window decides.
      } else if (trip.stage === 'fetch') {
        if (taxi ? meet(order, order.from, dt) : load(order.from, dt)) board(trip);
      } else if (taxi ? standing(order.to) : meet(order, order.to, dt)) {
        const current = trip;
        if (order.kind !== 'tourist') return pay(current);
        talk(current, [priceRiddle(order.fare)], () => pay(current));
      }
      hud.show({ icon: iconOf(order), fare: order.fare, tip: tipNow(trip), mood });
    },
  };
}
