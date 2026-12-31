// Orders of the driver for hire: who goes where, what it pays and how the tip melts on a rough
// ride. Pure: the running game (app/orders.ts) says where the car is and what shook it.
import { EATERS, RIDERS, type Client } from './order-clients';
import type { Riddle } from './riddles';

/** A place at the kerb where a car can stop, and the pavement beside it. */
export interface Stop {
  name: string;
  x: number;
  z: number;
  waitX: number;
  waitZ: number;
}

export type OrderKind = 'taxi' | 'courier' | 'tourist';

export interface Tariff {
  icon: string;
  /** ₴ for getting in and per km as the crow flies. */
  base: number;
  perKm: number;
  /** The full tip as a share of the fare. */
  tip: number;
  /** Share of the tip lost to the hardest pothole and to a crash at `CRASH_FULL_MPS`. */
  hole: number;
  crash: number;
}

const TAXI: Tariff = { icon: '🚕', base: 20, perKm: 25, tip: 0.4, hole: 0.01, crash: 0.25 };
export const TARIFFS: Readonly<Record<OrderKind, Tariff>> = {
  taxi: TAXI,
  tourist: { ...TAXI, icon: '🧳' },
  // Food pays little by itself: the money is in what has not been spilled.
  courier: { icon: '🍲', base: 15, perKm: 15, tip: 1.2, hole: 0.03, crash: 0.5 },
};
const CRASH_FULL_MPS = 8;

export interface Order {
  kind: OrderKind;
  client: Client;
  from: Stop;
  to: Stop;
  /** ₴ */
  fare: number;
  /** ₴ for a ride without a single blow. */
  tip: number;
  /** What a tourist says in English before the ride (game/tourist.ts). */
  riddles?: readonly Riddle[];
}

export interface Trip {
  order: Order;
  /** On the way to the start of the order, or with the client on board. */
  stage: 'fetch' | 'carry';
  /** What is left of the tip, 0…1. */
  mood: number;
  /** ₴ earned by understanding a tourist. */
  bonus: number;
}

/** The invented service the courier works for. */
export const COURIER_NAME = 'Гоп-Борщ';

/** The start is this far from the car and the end this far from the start, m. */
const FETCH_M = [120, 900] as const;
const CARRY_M = [700, 3000] as const;
/** What the dispatcher shows at once. */
export const OFFERS: readonly Exclude<OrderKind, 'tourist'>[] = [
  'taxi',
  'taxi',
  'courier',
  'courier',
];

const between = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

export const orderLength = ({ from, to }: Order): number => between(from, to);

export function makeOrder(kind: OrderKind, client: Client, from: Stop, to: Stop): Order {
  const tariff = TARIFFS[kind];
  const fare = Math.round(tariff.base + (tariff.perKm * between(from, to)) / 1000);
  return { kind, client, from, to, fare, tip: Math.round(fare * tariff.tip) };
}

/** Takes a random one out of the list. */
const draw = <T>(list: T[], random: () => number): T | undefined =>
  list.splice(Math.floor(random() * list.length), 1)[0];

const ring = (
  stops: readonly Stop[],
  at: { x: number; z: number },
  [near, far]: readonly [number, number],
): Stop[] => stops.filter(stop => between(stop, at) >= near && between(stop, at) <= far);

/** Where an order for a car at `at` begins, and where one from `from` may end. */
export const startsNear = (stops: readonly Stop[], at: { x: number; z: number }): Stop[] =>
  ring(stops, at, FETCH_M);
export const endsFrom = (stops: readonly Stop[], from: Stop): Stop[] =>
  ring(stops, from, CARRY_M).filter(stop => stop.name !== from.name);

/** What the dispatcher offers to a car at `at`, one order for each of `kinds`; empty far from the
 * town. Food comes from `kitchens`. */
export function offerOrders(
  stops: readonly Stop[],
  kitchens: readonly Stop[],
  at: { x: number; z: number },
  random: () => number,
  kinds = OFFERS,
): Order[] {
  const starts = { taxi: startsNear(stops, at), courier: startsNear(kitchens, at) };
  const clients = { taxi: [...RIDERS], courier: [...EATERS] };
  return kinds.flatMap(kind => {
    const from = draw(starts[kind], random);
    if (!from) return [];
    const to = draw(endsFrom(stops, from), random);
    return to ? [makeOrder(kind, draw(clients[kind], random)!, from, to)] : [];
  });
}

export const takeOrder = (order: Order): Trip => ({
  order,
  stage: 'fetch',
  mood: 1,
  bonus: 0,
});

/** A pothole (0…1) or a crash (m/s) spoils the ride; an empty car may shake as it likes. */
export function shakeTrip(trip: Trip, what: 'hole' | 'crash', force: number): void {
  if (trip.stage !== 'carry') return;
  const share = what === 'hole' ? force : Math.min(1, force / CRASH_FULL_MPS);
  trip.mood = Math.max(0, trip.mood - TARIFFS[trip.order.kind][what] * share);
}

/** The tip as it stands now, ₴; what good English earned does not melt. */
export const tipNow = ({ order, mood, bonus }: Trip): number =>
  Math.round(order.tip * mood) + bonus;
