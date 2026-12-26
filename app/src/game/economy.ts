// Money, hunger, the food in the bag and the school tests of the day. Pure: the running game keeps one state and saves it.

import type { TestLog } from './quiz';

/** Money in whole hryvnias. */
export const MONEY = {
  start: 200,
  /** Help from the town, so that nobody is stuck; real money comes from the English test (quiz.ts). */
  allowance: 25,
  allowanceEveryS: 5 * 60,
} as const;

export const HUNGER = {
  /** Food of a full stomach. */
  max: 100,
  /** From full to empty in 18 minutes of play: eating is due every 15–20. */
  perS: 100 / (18 * 60),
  /** Below this the player is told to eat. */
  low: 30,
  /** From here the warning pulses: under two minutes of food are left. */
  critical: 10,
  /** Share of the usual rate in the police cell. */
  cellRate: 0.25,
  /** Health lost each second on an empty stomach: full health lasts over three minutes. */
  starveHpPerS: 0.5,
  /** What a player has at least after WASTED. */
  afterRespawn: 50,
} as const;

/** `minuteS` of a ride are covered by the unlock fee; each further started minute costs `perMin`. */
export const RENTAL = {
  bicycle: { unlock: 5, perMin: 1 },
  scooter: { unlock: 10, perMin: 2 },
} as const;
export const RENTAL_MINUTE_S = 60;

/** How a food is eaten: the clip of the body. */
export type Eating = 'eat_bite' | 'eat_bowl' | 'drink';

export interface Food {
  id: string;
  name: string;
  icon: string;
  price: number;
  /** How much hunger it takes away. */
  food: number;
  eating: Eating;
  /** Colour of the thing in the hand. */
  colour: readonly [number, number, number];
}

export const FOODS: readonly Food[] = [
  { id: 'apple', name: 'Яблуко', icon: '🍎', price: 10, food: 12, eating: 'eat_bite', colour: [0.8, 0.12, 0.1] },
  { id: 'bun', name: 'Булочка з маком', icon: '🥐', price: 18, food: 25, eating: 'eat_bite', colour: [0.82, 0.55, 0.2] },
  { id: 'sandwich', name: 'Бутерброд із сиром', icon: '🥪', price: 30, food: 40, eating: 'eat_bite', colour: [0.95, 0.75, 0.3] },
  { id: 'porridge', name: 'Гречана каша', icon: '🥣', price: 35, food: 50, eating: 'eat_bowl', colour: [0.45, 0.27, 0.12] },
  { id: 'borscht', name: 'Борщ', icon: '🍲', price: 45, food: 60, eating: 'eat_bowl', colour: [0.6, 0.07, 0.08] },
  { id: 'varenyky', name: 'Вареники', icon: '🥟', price: 45, food: 60, eating: 'eat_bowl', colour: [0.95, 0.88, 0.65] },
  { id: 'water', name: 'Вода', icon: '💧', price: 10, food: 4, eating: 'drink', colour: [0.45, 0.72, 0.95] },
  { id: 'uzvar', name: 'Узвар', icon: '🥤', price: 18, food: 14, eating: 'drink', colour: [0.55, 0.24, 0.1] },
  { id: 'bread', name: 'Хліб', icon: '🍞', price: 14, food: 20, eating: 'eat_bite', colour: [0.81, 0.54, 0.27] },
  { id: 'coffee', name: 'Кава', icon: '☕', price: 22, food: 12, eating: 'drink', colour: [0.21, 0.09, 0.04] },
]; // prettier-ignore

export const SHOP_NAMES = { machine: 'Автомат', kiosk_a: 'Хліб', kiosk_b: 'Кава' };
export type Shop = keyof typeof SHOP_NAMES;
export function stock(shop: Shop): readonly Food[] {
  const ids =
    shop === 'kiosk_a'
      ? ['bread', 'bun', 'sandwich']
      : shop === 'kiosk_b'
        ? ['coffee', 'water', 'uzvar']
        : null;
  return FOODS.filter(f => (ids ? ids.includes(f.id) : f.id !== 'coffee' && f.id !== 'bread'));
}
export const healing = (food: Food): number => Math.ceil(food.food / 2);

export const BAG_SLOTS = 8;

export const foodById = (id: string): Food | undefined => FOODS.find(food => food.id === id);

export interface Economy {
  money: number;
  /** 0 = starving … HUNGER.max = full. */
  stomach: number;
  /** Food ids, at most BAG_SLOTS. */
  bag: string[];
  /** Seconds of play towards the next allowance. */
  allowanceS: number;
  tests: TestLog;
}

export const newEconomy = (): Economy => ({
  money: MONEY.start,
  stomach: HUNGER.max,
  bag: [],
  allowanceS: 0,
  tests: { day: '', paid: {} },
});

const within = (value: unknown, min: number, max: number, other: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : other;

/** A saved state; whatever is missing or damaged starts anew. */
export function parseEconomy(text: string | null): Economy {
  const fresh = newEconomy();
  if (!text) return fresh;
  try {
    const saved = JSON.parse(text) as Partial<Economy>;
    return {
      money: Math.floor(within(saved.money, 0, 1e9, fresh.money)),
      stomach: within(saved.stomach, 0, HUNGER.max, fresh.stomach),
      bag: Array.isArray(saved.bag)
        ? saved.bag.filter(id => typeof id === 'string' && foodById(id)).slice(0, BAG_SLOTS)
        : [],
      allowanceS: within(saved.allowanceS, 0, MONEY.allowanceEveryS, 0),
      tests:
        typeof saved.tests?.day === 'string' && typeof saved.tests.paid === 'object'
          ? { day: saved.tests.day, paid: { ...saved.tests.paid } }
          : fresh.tests,
    };
  } catch {
    return fresh;
  }
}

/** Takes the money if there is enough. */
export function pay(e: Economy, sum: number): boolean {
  if (e.money < sum) return false;
  e.money -= sum;
  return true;
}

export type Purchase = 'ok' | 'money' | 'full';

export function buy(e: Economy, food: Food): Purchase {
  if (e.bag.length >= BAG_SLOTS) return 'full';
  if (!pay(e, food.price)) return 'money';
  e.bag.push(food.id);
  return 'ok';
}

/** Takes the food of a slot out of the bag and into the stomach. */
export function eat(e: Economy, slot: number): Food | null {
  const food = foodById(e.bag[slot] ?? '');
  if (!food) return null;
  e.bag.splice(slot, 1);
  e.stomach = Math.min(HUNGER.max, e.stomach + food.food);
  return food;
}

/** `dt` seconds of play; `rate` slows hunger. Returns the allowance paid now. */
export function passTime(e: Economy, dt: number, rate = 1): number {
  e.stomach = Math.max(0, e.stomach - HUNGER.perS * rate * dt);
  e.allowanceS += dt;
  if (e.allowanceS < MONEY.allowanceEveryS) return 0;
  e.allowanceS -= MONEY.allowanceEveryS;
  e.money += MONEY.allowance;
  return MONEY.allowance;
}

/** What the minutes of a ride cost beyond the unlock fee, after `rideS` seconds. */
export const rideMinutes = (rideS: number): number =>
  Math.max(0, Math.ceil(rideS / RENTAL_MINUTE_S) - 1);
