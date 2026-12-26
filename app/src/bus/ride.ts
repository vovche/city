// The rules of a ride: who may get on and off, and which place is taken. Pure.
import { placesOf, type Place } from './seats';
import type { BusState } from './timetable';
import type { BusKind } from './types';

/**
 * All that tells where a passenger is. The bus itself comes from the timetable and the clock, so
 * this is what friends in one room would have to tell each other.
 */
export interface Passenger {
  route: string;
  bus: number;
  place: number;
}

export type BoardRefusal = 'doors' | 'money' | 'full';

export function boarding(
  state: BusState,
  money: number,
  fare: number,
  place: number | null,
): BoardRefusal | null {
  if (state.stop === null || state.doors < 0.5) return 'doors';
  if (place === null) return 'full';
  return money < fare ? 'money' : null;
}

/** Off only at a stop with the doors open: never between stops. */
export function mayAlight(state: BusState): boolean {
  return state.stop !== null && state.doors >= 0.5;
}

/** The first free seat, else the first free place at all. */
export function freePlace(kind: BusKind, taken: ReadonlySet<number>): number | null {
  const index = placesOf(kind).findIndex((_, i) => !taken.has(i));
  return index < 0 ? null : index;
}

/** The next free place forwards or backwards that sits or stands as asked. */
export function otherPlace(
  kind: BusKind,
  from: number,
  step: 1 | -1,
  seated: boolean,
  taken: ReadonlySet<number> = new Set(),
): number {
  const places = placesOf(kind);
  const n = places.length;
  for (let i = 1; i < n; i++) {
    const at = (((from + step * i) % n) + n) % n;
    if (places[at]!.seated === seated && !taken.has(at)) return at;
  }
  return from;
}

/** The nearest place to `place` that stands (or sits): for the key that gets up and sits down. */
export function turnPlace(kind: BusKind, place: number): number {
  const places: Place[] = placesOf(kind);
  const here = places[place]!;
  let best = place;
  let far = Infinity;
  places.forEach((other, i) => {
    if (other.seated === here.seated) return;
    const d = Math.hypot(other.x - here.x, other.z - here.z);
    if (d < far) [best, far] = [i, d];
  });
  return best;
}

export function waitText(seconds: number): string {
  if (seconds <= 0) return 'вже тут';
  const s = Math.ceil(seconds);
  const minutes = Math.floor(s / 60);
  return minutes > 0 ? `через ${minutes} хв ${s % 60} с` : `через ${s} с`;
}
