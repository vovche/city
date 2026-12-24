// Reads plots.json and grounds.json of a map package, where it has them. Pure.
import type { Ground, HouseRow, Plot } from './plan-types';
import { readHouse } from './town-index';

const PLOT_CELL_M = 32;

const isRow = (row: unknown): row is number[] => Array.isArray(row) && row.length >= 13;

/** Plots by row of the house in `buildings`; a plot without a house there is left out. */
export function readPlots(file: unknown, buildings: readonly HouseRow[]): Map<number, Plot> {
  const found = new Map<number, Plot>();
  const rows = (file as { plots?: unknown[] } | null)?.plots ?? [];
  const places = new Map<string, number[]>();
  buildings.forEach((row, id) => {
    const { x, z } = readHouse(row, id);
    const key = `${Math.floor(x / PLOT_CELL_M)},${Math.floor(z / PLOT_CELL_M)}`;
    const list = places.get(key);
    if (list) list.push(id);
    else places.set(key, [id]);
  });
  for (const row of rows) {
    if (!isRow(row)) continue;
    const [, x, z, ux, uz, left, right, front, back, side, drive, driveKind, seed] =
      row as unknown as readonly number[] & { length: 13 };
    const id = houseAt(places, buildings, x!, z!);
    if (id === null) continue;
    const [vx, vz] = [uz! * side!, -ux! * side!];
    const corners = buildings[id]!;
    let halfS = 0;
    let halfB = 0;
    for (let c = 0; c < 8; c += 2) {
      const [dx, dz] = [corners[c]! - x!, corners[c + 1]! - z!];
      halfS = Math.max(halfS, Math.abs(dx * ux! + dz * uz!));
      halfB = Math.max(halfB, Math.abs(dx * vx + dz * vz));
    }
    // A drive that would run through the house means: only a gate.
    const beside = Math.abs(drive!) > halfS + 0.8;
    found.set(id, {
      house: id,
      x: x!,
      z: z!,
      ux: ux!,
      uz: uz!,
      vx,
      vz,
      left: -left!,
      right: right!,
      front: -front!,
      back: back!,
      halfS,
      halfB,
      road: -front! - 1.5,
      sharedLeft: false,
      sharedRight: false,
      gate: drive!,
      drive: beside ? drive! : null,
      driveKind: driveKind!,
      seed: seed! & 0xffff,
    });
  }
  return found;
}

function houseAt(
  places: ReadonlyMap<string, number[]>,
  buildings: readonly HouseRow[],
  x: number,
  z: number,
): number | null {
  let best: number | null = null;
  let nearest = 3;
  for (const ox of [-1, 0, 1])
    for (const oz of [-1, 0, 1]) {
      const key = `${Math.floor(x / PLOT_CELL_M) + ox},${Math.floor(z / PLOT_CELL_M) + oz}`;
      for (const id of places.get(key) ?? []) {
        const house = readHouse(buildings[id]!, id);
        const distance = Math.hypot(house.x - x, house.z - z);
        if (distance < nearest) [best, nearest] = [id, distance];
      }
    }
  return best;
}

export function readGrounds(file: unknown): Ground[] {
  if (!Array.isArray(file)) return [];
  return file.filter(
    (ground): ground is Ground =>
      typeof ground?.kind === 'string' && Array.isArray(ground.points) && ground.points.length >= 6,
  );
}
