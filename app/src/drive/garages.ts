// The garages: a painted bay beside a road where a stopped car gets its suspension repaired. All of
// them lie on paved ground of the built map, off the carriageways. Pure.

import { homeOnly } from '../app/town';

export const GARAGE_NAME = 'СТО «Тихий хід»';

export interface Garage {
  /** Middle of the bay, m. */
  x: number;
  z: number;
  /** The way a car drives in. */
  yaw: number;
  street: string;
}

export const GARAGES: readonly Garage[] = homeOnly([
  { x: 1112, z: 140, yaw: -1.288, street: 'вулиця Перемоги' },
  { x: 281, z: 1274, yaw: -0.763, street: 'провулок Лебедєвої' },
  { x: 3876.2, z: 582.9, yaw: 0.822, street: 'східний виїзд' },
]);

export const BAY = { length: 7, width: 3.6 } as const;

/** Level platform relative to the bay, metres. The right verge can drop away sharply. */
export const TOOL_PAD = {
  width: 1.9,
  height: 1.05,
  depth: 7.4,
  back: 0.29,
  aside: BAY.width / 2 + 1.1,
} as const;

/** The garage in whose bay the middle of a car stands. */
export function garageAt(x: number, z: number): Garage | null {
  for (const garage of GARAGES) {
    const dx = x - garage.x;
    const dz = z - garage.z;
    const sin = Math.sin(garage.yaw);
    const cos = Math.cos(garage.yaw);
    const along = Math.abs(dx * sin + dz * cos);
    const across = Math.abs(dx * cos - dz * sin);
    if (along < BAY.length / 2 && across < BAY.width / 2) return garage;
  }
  return null;
}

/** The apron is level even on the verge. Sample the edges and the interior (a road
 * can cross the middle). Wait for the whole surface rather than caching a partial tile. */
const PAD_STEP_M = 0.4;
const CURB_M = 0.08;
export function garagePad(garage: Garage, heightAt: (x: number, z: number) => number | null) {
  const { width, depth, aside, back } = TOOL_PAD;
  const c = Math.cos(garage.yaw),
    s = Math.sin(garage.yaw);
  const nx = Math.ceil(width / PAD_STEP_M),
    nz = Math.ceil(depth / PAD_STEP_M);
  let low = Infinity,
    high = -Infinity;
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const u = aside + width * (i / nx - 0.5),
        v = back + depth * (j / nz - 0.5);
      const y = heightAt(garage.x + c * u + s * v, garage.z - s * u + c * v);
      if (y === null) return null;
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
  const top = high + CURB_M;
  return { top, height: Math.max(TOOL_PAD.height, top - low + CURB_M) };
}

export const GARAGE_TOOLS = ['tire-changer', 'floor-jack', 'compressor', 'tool-cart'] as const;
export function toolGarage(name: string, x: number, z: number) {
  if (!GARAGE_TOOLS.some(tool => name === tool)) return;
  return GARAGES.find(g => Math.hypot(x - g.x, z - g.z) < BAY.length);
}
