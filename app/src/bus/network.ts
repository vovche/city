// The built network and its timetable.
import data from './routes.json';
import { createLine, type Line } from './timetable';
import type { BusNetwork } from './types';

export const NETWORK = data as unknown as BusNetwork;

let lines: Line[] | null = null;
export const busLines = (): Line[] => (lines ??= NETWORK.routes.map(createLine));

/** Seconds of the clock all players share. */
export const busTime = (): number => Date.now() / 1000;
