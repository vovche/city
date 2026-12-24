// Small tools of the planner: repeatable chance, a grid of things by place, distances.

/** 0..1, the same for the same numbers everywhere and always. */
export function chance(a: number, b = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Things by the squares they touch. */
export class PlaceGrid<T> {
  private readonly cells = new Map<number, T[]>();
  constructor(private readonly cellM: number) {}
  private cell(v: number): number {
    return Math.floor(v / this.cellM) + 2048;
  }
  add(x0: number, z0: number, x1: number, z1: number, item: T): void {
    for (let x = this.cell(x0); x <= this.cell(x1); x++)
      for (let z = this.cell(z0); z <= this.cell(z1); z++) {
        const key = x * 4096 + z;
        const cell = this.cells.get(key);
        if (cell) cell.push(item);
        else this.cells.set(key, [item]);
      }
  }
  at(x: number, z: number): readonly T[] {
    return this.cells.get(this.cell(x) * 4096 + this.cell(z)) ?? NOTHING;
  }
  /** Every thing whose squares meet the rectangle, once. */
  within(x0: number, z0: number, x1: number, z1: number): Set<T> {
    const found = new Set<T>();
    for (let x = this.cell(x0); x <= this.cell(x1); x++)
      for (let z = this.cell(z0); z <= this.cell(z1); z++)
        for (const item of this.cells.get(x * 4096 + z) ?? NOTHING) found.add(item);
    return found;
  }
}
const NOTHING: never[] = [];

export function insidePolygon(points: readonly number[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const zi = points[i + 1]!;
    const zj = points[j + 1]!;
    if (zi > z !== zj > z && x < ((points[j]! - points[i]!) * (z - zi)) / (zj - zi) + points[i]!)
      inside = !inside;
  }
  return inside;
}

/** Metres to the border, positive inside. */
export function depthInPolygon(points: readonly number[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const ax = points[j]!;
    const az = points[j + 1]!;
    const dx = points[i]! - ax;
    const dz = points[i + 1]! - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return insidePolygon(points, x, z) ? best : -best;
}
