// What each car model can do, as shares of the plain car of vehicle-dynamics.ts. Pure.
import { CAR_SPECS } from './car-specs';

export interface Handling {
  /** Top speed with and without Shift. */
  top: number;
  accel: number;
  /** Turn rate at full lock. */
  turn: number;
  /** Circle of the body against walls, m. */
  radius: number;
}

export const PLAIN_HANDLING: Handling = { top: 1, accel: 1, turn: 1, radius: 1.35 };

const row = (top: number, accel: number, turn: number, radius = 1.35): Handling => ({
  top,
  accel,
  turn,
  radius,
});

const MODELS: Readonly<Record<string, Handling>> = {
  microlino: row(0.55, 0.55, 1.35, 0.9),
  smart: row(0.8, 0.8, 1.28, 1),
  inster: row(0.9, 0.92, 1.12, 1.15),
  jimny: row(0.82, 0.75, 0.95, 1.15),
  enyaq: row(1.04, 1.15, 0.9, 1.4),
  'octavia-combi': row(1.02, 1, 0.97),
  'passat-b3': row(0.95, 0.82, 0.98),
};

export const handlingOf = (model: string | undefined): Handling =>
  (model ? MODELS[model] : undefined) ?? PLAIN_HANDLING;

const ELECTRIC = new Set(
  Object.entries(CAR_SPECS)
    .filter(([, spec]) => spec.electric)
    .map(([id]) => id),
);
export const isElectric = (model: string | undefined): boolean =>
  model !== undefined && ELECTRIC.has(model.replace(/^hero\//, ''));
