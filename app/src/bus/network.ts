// The built network and its timetable.
import { AT_HOME } from '../app/town';
import data from './routes.json';
import { createLine, type Line } from './timetable';
import type { BusNetwork } from './types';

export const NETWORK = (AT_HOME ? data : { stops: [], routes: [] }) as unknown as BusNetwork;

let lines: Line[] | null = null;
export const busLines = (): Line[] => (lines ??= NETWORK.routes.map(createLine));

let clock: (() => number) | null = null;
/** Uses an external clock in seconds (e.g. room time in multiplayer); null restores wall clock. */
export function setBusClock(next: (() => number) | null): void {
  clock = next;
}

/** Seconds of the clock all players share. */
export const busTime = (): number => (clock ? clock() : Date.now() / 1000);
