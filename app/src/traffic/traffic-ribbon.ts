// The road a car has right in front of it: evenly spaced lane points in a fixed ring buffer. The
// car slides along the ribbon, so its pose, its look-ahead and its wheel heights are plain
// interpolation; roads, turns and surface probes are only read when a point is added. Pure.

/** Distance between two points, m. */
export const RIBBON_STEP_M = 1.5;
/** Points kept ahead of the car: braking from town speed needs about 35 m. */
export const RIBBON_AHEAD = 36;
/** Power of two; what is left beside the points ahead lies behind the car, for its rear axle. */
const CAPACITY = 64;
const MASK = CAPACITY - 1;
/** Braking the speed profile plans with, m/s². */
const PROFILE_BRAKE_MPS2 = 2.6;

export interface RibbonSample {
  x: number;
  y: number;
  z: number;
  /** Unit heading. */
  hx: number;
  hz: number;
  /** Rise of the road from the left to the right wheels, per metre. */
  bank: number;
}

export class Ribbon {
  /** Absolute index of the oldest point and one past the newest one. */
  first = 0;
  end = 0;
  private readonly xs = new Float64Array(CAPACITY);
  private readonly ys = new Float64Array(CAPACITY);
  private readonly zs = new Float64Array(CAPACITY);
  private readonly hxs = new Float64Array(CAPACITY);
  private readonly hzs = new Float64Array(CAPACITY);
  private readonly banks = new Float64Array(CAPACITY);
  private readonly limits = new Float64Array(CAPACITY);
  private readonly rooms = new Float64Array(CAPACITY);
  private readonly edges = new Int32Array(CAPACITY);
  private readonly alongs = new Float64Array(CAPACITY);

  clear(): void {
    this.first = 0;
    this.end = 0;
  }

  /** Adds a point; one with a lower speed limit makes the points before it slow down in time. */
  push(x: number, z: number, hx: number, hz: number, limit: number, room: number): void {
    const at = this.end & MASK;
    this.xs[at] = x;
    this.zs[at] = z;
    this.hxs[at] = hx;
    this.hzs[at] = hz;
    this.limits[at] = limit;
    this.rooms[at] = room;
    this.end++;
    if (this.end - this.first > CAPACITY) this.first = this.end - CAPACITY;
    let next = limit;
    for (let k = this.end - 2; k >= this.first; k--) {
      const reachable = Math.sqrt(next * next + 2 * PROFILE_BRAKE_MPS2 * RIBBON_STEP_M);
      if (this.limits[k & MASK]! <= reachable) break;
      this.limits[k & MASK] = reachable;
      next = reachable;
    }
  }

  /** Notes the street of the newest point and the distance along it; −1 between streets. */
  mark(edge: number, along: number): void {
    this.edges[(this.end - 1) & MASK] = edge;
    this.alongs[(this.end - 1) & MASK] = along;
  }

  /** Forgets the points after `index`. */
  cut(index: number): void {
    this.end = Math.min(this.end, index + 1);
  }

  setHeight(index: number, y: number, bank: number): void {
    this.ys[index & MASK] = y;
    this.banks[index & MASK] = bank;
  }

  x(index: number): number {
    return this.xs[index & MASK]!;
  }
  y(index: number): number {
    return this.ys[index & MASK]!;
  }
  z(index: number): number {
    return this.zs[index & MASK]!;
  }
  hx(index: number): number {
    return this.hxs[index & MASK]!;
  }
  hz(index: number): number {
    return this.hzs[index & MASK]!;
  }
  edge(index: number): number {
    return this.edges[index & MASK]!;
  }
  along(index: number): number {
    return this.alongs[index & MASK]!;
  }
  /** Free street to the right of the lane, m. */
  room(index: number): number {
    return this.rooms[index & MASK]!;
  }

  /** Planned speed at `distance` metres from point 0, m/s. */
  limitAt(distance: number): number {
    const at = Math.min(Math.max(distance / RIBBON_STEP_M, this.first), this.end - 1);
    const low = Math.min(Math.floor(at), Math.max(this.end - 2, this.first));
    const high = Math.min(low + 1, this.end - 1);
    const a = this.limits[low & MASK]!;
    return a + (this.limits[high & MASK]! - a) * (at - low);
  }

  /** Pose at `distance` metres from point 0, clamped to the known points. */
  sample(distance: number, out: RibbonSample): void {
    const at = Math.min(Math.max(distance / RIBBON_STEP_M, this.first), this.end - 1);
    const low = Math.min(Math.floor(at), Math.max(this.end - 2, this.first));
    const a = low & MASK;
    const b = Math.min(low + 1, this.end - 1) & MASK;
    const t = at - low;
    out.x = this.xs[a]! + (this.xs[b]! - this.xs[a]!) * t;
    out.y = this.ys[a]! + (this.ys[b]! - this.ys[a]!) * t;
    out.z = this.zs[a]! + (this.zs[b]! - this.zs[a]!) * t;
    out.bank = this.banks[a]! + (this.banks[b]! - this.banks[a]!) * t;
    const hx = this.hxs[a]! + (this.hxs[b]! - this.hxs[a]!) * t;
    const hz = this.hzs[a]! + (this.hzs[b]! - this.hzs[a]!) * t;
    const length = Math.hypot(hx, hz);
    out.hx = length > 1e-6 ? hx / length : this.hxs[a]!;
    out.hz = length > 1e-6 ? hz / length : this.hzs[a]!;
  }
}
