// Grip, top speed, acceleration and braking by surface and wetness. Pure.
import type { SurfaceKind } from './surface-kind';

/** Multipliers of the dry-asphalt drive; 1 changes nothing. */
export interface Traction {
  top: number;
  accel: number;
  brake: number;
  grip: number;
  /** Extra rolling loss, 1/s. */
  drag: number;
  /** Sideways push of slippery mud, m/s². */
  wander: number;
}

const row = (
  top: number,
  accel: number,
  brake: number,
  grip: number,
  drag = 0,
  wander = 0,
): Traction => ({ top, accel, brake, grip, drag, wander });

const DRY: Readonly<Record<SurfaceKind, Traction>> = {
  asphalt: row(1, 1, 1, 1),
  gravel: row(0.65, 0.8, 0.8, 0.75, 0.05),
  dirt: row(0.5, 0.7, 0.7, 0.65, 0.1),
  grass: row(0.4, 0.6, 0.65, 0.55, 0.3),
  field: row(0.2, 0.4, 0.6, 0.45, 1),
  mud: row(0.18, 0.35, 0.5, 0.35, 1.2, 2),
};
const WET: Readonly<Record<SurfaceKind, Traction>> = {
  asphalt: row(0.9, 0.85, 0.65, 0.55),
  gravel: row(0.55, 0.65, 0.6, 0.45, 0.1, 1),
  dirt: row(0.3, 0.45, 0.45, 0.22, 0.25, 6),
  grass: row(0.28, 0.4, 0.45, 0.28, 0.4, 4),
  field: row(0.15, 0.3, 0.45, 0.2, 1.2, 5),
  mud: row(0.12, 0.25, 0.4, 0.16, 1.5, 6),
};
/** Packed snow and slush by winter. */
const WINTER: Readonly<Record<SurfaceKind, Traction>> = {
  asphalt: row(0.85, 0.65, 0.5, 0.45),
  gravel: row(0.55, 0.55, 0.5, 0.4, 0.1, 1),
  dirt: row(0.45, 0.5, 0.45, 0.38, 0.15, 2),
  grass: row(0.35, 0.45, 0.45, 0.35, 0.4, 1),
  field: row(0.2, 0.35, 0.45, 0.3, 1),
  mud: row(0.4, 0.45, 0.4, 0.3, 0.3, 1),
};
/** Black ice on a road, and the frozen water. */
const ICE: Traction = row(0.85, 0.35, 0.2, 0.18);

/** How much of a surface's penalty an off-road vehicle is spared. */
const OFFROAD_SPARED = 0.6;
const OFFROAD_MODEL = /tractor|cybertruck|uaz|jimny|offroad/i;

export const isOffroadModel = (model: string | undefined): boolean =>
  OFFROAD_MODEL.test(model ?? '');

/** `wet`: 0 dry … 1 pouring. `winter` replaces both. */
export function tractionFor(
  kind: SurfaceKind,
  wet: number,
  offroad = false,
  winter: 'snow' | 'ice' | null = null,
): Traction {
  const frozen = winter === 'ice' ? ICE : winter === 'snow' ? WINTER[kind] : null;
  const dry = frozen ?? DRY[kind];
  const rain = frozen ?? WET[kind];
  const share = Math.min(Math.max(wet, 0), 1);
  const out = {} as Traction;
  for (const key of Object.keys(dry) as (keyof Traction)[]) {
    const value = dry[key] + (rain[key] - dry[key]) * share;
    const ideal = key === 'drag' || key === 'wander' ? 0 : 1;
    out[key] = offroad ? value + (ideal - value) * OFFROAD_SPARED : value;
  }
  return out;
}
