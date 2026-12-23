// Pure car motion of the editor's «Трафік» preview. Cars random-walk the directed network of
// traffic-preview-graph.ts in the right lane, turn smoothly at nodes, take every branch of a
// T-junction and U-turn at a dead end. Only cars near the view exist; nothing here touches the
// game traffic (src/traffic) or the session. The frame step allocates nothing.
import type { RoadGraph } from './road-graph';
import type { Street } from './road-source';
import {
  buildTrafficNetwork,
  matchingTrafficEdge,
  cellKey,
  TRAFFIC_CELL_M,
  type TrafficNetwork,
} from './traffic-preview-graph';

export const MAX_PREVIEW_CARS = 240;
/** Cars per km of street inside the view. */
export const PREVIEW_DENSITY_PER_KM = 7;
/** Seconds a car stays marked after a dead-end U-turn. */
export const DEAD_END_MARK_S = 2.5;
/** Per-car speed spread around the class speed, ± fraction. */
const SPEED_SPREAD = 0.15;
/** Right-lane offset of a real car from the centre line, m. */
const LANE_M = 2.2;
/** A turn is spread over this much road on either side of the node, m. */
const BLEND_M = 7;
/** Longest simulated frame, s: a stalled tab must not teleport the cars. */
const MAX_FRAME_S = 0.25;
/** The view moved/zoomed by this fraction: re-collect the spawn candidates. */
const REFRESH_SHIFT = 0.2;
const REFRESH_ZOOM = 1.2;
/** A car this far out (× view radius) is reused for a new car inside the view. */
const RESPAWN_RADIUS = 1.15;
const SPAWN_TRIES = 6;
const MAX_HOPS_PER_FRAME = 64;
const SEED = 0x2b4c_7f1d;

/** Car tone: the edge tone (base 0, changed 1, isolated 2) or 3 just after a dead-end U-turn. */
export const DEAD_END_TONE = 3;

/** Ground the preview covers: a circle round the camera target, m. */
export interface TrafficView {
  x: number;
  z: number;
  radius: number;
}

export interface PreviewCar {
  active: boolean;
  /** Directed edge; `prev`/`next` are −1 when unknown. */
  edge: number;
  prev: number;
  next: number;
  /** Metres from the edge start. */
  distance: number;
  /** Multiplier on the class speed. */
  pace: number;
  /** Own PRNG state: a car's route does not depend on other cars or frame splits. */
  seed: number;
  /** Seconds since spawn (fade-in) and of dead-end mark left. */
  age: number;
  mark: number;
  /** Pose: lane position and unit heading. */
  x: number;
  z: number;
  hx: number;
  hz: number;
  tone: number;
}

/** Glyph length for a view of this radius: about 1.6 % of it, never under a real car. */
export const glyphLength = (radius: number): number => Math.min(60, Math.max(5, radius * 0.016));
/** Cars keep to their side of the street even when the glyph outgrows the lane. */
export const laneOffset = (radius: number): number => Math.max(LANE_M, glyphLength(radius) * 0.42);
/** Wide views run faster so the motion still reads from far above. */
export const previewTimeScale = (radius: number): number => Math.min(8, Math.max(1, radius / 400));

function random(car: { seed: number }): number {
  car.seed = (car.seed + 0x6d2b79f5) >>> 0;
  let t = car.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Heading change from edge a into edge b; a U-turn always swings left (right-hand traffic). */
function turnDelta(net: TrafficNetwork, a: number, b: number): number {
  if (b === (a ^ 1)) return -Math.PI;
  let d = net.heading[b]! - net.heading[a]!;
  if (d > Math.PI) d -= 2 * Math.PI;
  else if (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

export class TrafficPreview {
  readonly cars: PreviewCar[] = [];
  private net: TrafficNetwork | null = null;
  private roads: readonly Street[] | null = null;
  private graph: RoadGraph | undefined;
  private readonly spawner = { seed: SEED };
  private readonly candEdge: number[] = [];
  private readonly candSum: number[] = [];
  private candWeight = 0;
  private target = 0;
  private viewX = NaN;
  private viewZ = NaN;
  private viewR = NaN;

  constructor(
    readonly maxCars = MAX_PREVIEW_CARS,
    private readonly densityPerKm = PREVIEW_DENSITY_PER_KM,
  ) {
    for (let i = 0; i < maxCars; i++)
      this.cars.push({
        active: false,
        edge: -1,
        prev: -1,
        next: -1,
        distance: 0,
        pace: 1,
        seed: 0,
        age: 0,
        mark: 0,
        x: 0,
        z: 0,
        hx: 1,
        hz: 0,
        tone: 0,
      });
  }

  get network(): TrafficNetwork | null {
    return this.net;
  }

  get activeCount(): number {
    let n = 0;
    for (const car of this.cars) if (car.active) n++;
    return n;
  }

  /** Follows the effective streets; false when `roads` (and `graph`) are the ones already
   * shown, so it is cheap to call every frame. Cars on segments that survive the edit keep
   * their place; the rest reappear elsewhere in view. */
  setNetwork(
    roads: readonly Street[],
    options: { graph?: RoadGraph; changed?: Iterable<string> } = {},
  ): boolean {
    if (roads === this.roads && options.graph === this.graph) return false;
    this.roads = roads;
    this.graph = options.graph;
    this.setNetworkData(buildTrafficNetwork(roads, options));
    return true;
  }

  setNetworkData(next: TrafficNetwork): void {
    const old = this.net;
    this.net = next;
    this.viewR = NaN;
    const map = (e: number) => (old && e >= 0 ? matchingTrafficEdge(old, e, next) : -1);
    for (const car of this.cars) {
      if (!car.active) continue;
      const edge = map(car.edge);
      if (edge < 0) {
        car.active = false;
        continue;
      }
      car.edge = edge;
      car.distance = Math.min(car.distance, next.length[edge]!);
      car.prev = map(car.prev);
      car.next = this.choose(car, edge);
    }
  }

  /** Advances the preview by `dt` real seconds around `view`. */
  update(dt: number, view: TrafficView): void {
    const net = this.net;
    if (!net || !net.edgeCount || !(view.radius > 0)) {
      for (const car of this.cars) car.active = false;
      return;
    }
    this.refresh(view);
    const real = Number.isFinite(dt) && dt > 0 ? Math.min(dt, MAX_FRAME_S) : 0;
    const step = real * previewTimeScale(view.radius);
    const lane = laneOffset(view.radius);
    const limit = (view.radius * RESPAWN_RADIUS) ** 2;
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i]!;
      if (i >= this.target) {
        car.active = false;
        continue;
      }
      if (car.active) this.advance(net, car, step, real);
      else if (!this.spawn(net, car, view)) continue;
      this.pose(net, car, lane);
      if ((car.x - view.x) ** 2 + (car.z - view.z) ** 2 > limit && this.spawn(net, car, view))
        this.pose(net, car, lane);
    }
  }

  /** Spawn candidates and the car count follow the view only when it moved or zoomed enough. */
  private refresh(view: TrafficView): void {
    const r = view.radius;
    if (
      Math.hypot(view.x - this.viewX, view.z - this.viewZ) <= r * REFRESH_SHIFT &&
      r <= this.viewR * REFRESH_ZOOM &&
      r * REFRESH_ZOOM >= this.viewR
    )
      return;
    this.viewX = view.x;
    this.viewZ = view.z;
    this.viewR = r;
    const net = this.net!;
    this.candEdge.length = 0;
    this.candSum.length = 0;
    this.candWeight = 0;
    let inView = 0;
    const reach = (r + TRAFFIC_CELL_M * Math.SQRT1_2) ** 2;
    const c0x = Math.floor((view.x - r) / TRAFFIC_CELL_M),
      c1x = Math.floor((view.x + r) / TRAFFIC_CELL_M);
    const c0z = Math.floor((view.z - r) / TRAFFIC_CELL_M),
      c1z = Math.floor((view.z + r) / TRAFFIC_CELL_M);
    for (let cx = c0x; cx <= c1x; cx++)
      for (let cz = c0z; cz <= c1z; cz++) {
        const mx = (cx + 0.5) * TRAFFIC_CELL_M,
          mz = (cz + 0.5) * TRAFFIC_CELL_M;
        if ((mx - view.x) ** 2 + (mz - view.z) ** 2 > reach) continue;
        const key = cellKey(mx, mz);
        const list = net.cells.get(key);
        if (!list) continue;
        inView += net.cellLength.get(key) ?? 0;
        for (const k of list) {
          // Weight by length, capped so one long rural edge does not take every car.
          this.candWeight += Math.min(net.length[2 * k]!, TRAFFIC_CELL_M);
          this.candEdge.push(k);
          this.candSum.push(this.candWeight);
        }
      }
    this.target = Math.min(this.maxCars, Math.round((inView / 1000) * this.densityPerKm));
  }

  private spawn(net: TrafficNetwork, car: PreviewCar, view: TrafficView): boolean {
    car.active = false;
    if (!this.candEdge.length) return false;
    const r2 = view.radius * view.radius;
    for (let t = 0; t < SPAWN_TRIES; t++) {
      const pick = random(this.spawner) * this.candWeight;
      let lo = 0,
        hi = this.candSum.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (this.candSum[mid]! <= pick) lo = mid + 1;
        else hi = mid;
      }
      const e = 2 * this.candEdge[lo]! + (random(this.spawner) < 0.5 ? 0 : 1);
      const d = random(this.spawner) * net.length[e]!;
      const x = net.ax[e]! + net.ux[e]! * d,
        z = net.az[e]! + net.uz[e]! * d;
      if ((x - view.x) ** 2 + (z - view.z) ** 2 > r2) continue;
      car.active = true;
      car.edge = e;
      car.distance = d;
      car.prev = -1;
      car.seed = (random(this.spawner) * 4294967296) >>> 0;
      car.pace = 1 + (random(car) * 2 - 1) * SPEED_SPREAD;
      car.next = this.choose(car, e);
      car.age = 0;
      car.mark = 0;
      return true;
    }
    return false;
  }

  /** The edge after `edge`: any branch but straight back, or back only at a dead end. */
  private choose(car: PreviewCar, edge: number): number {
    const net = this.net!;
    const node = net.to[edge]!,
      back = edge ^ 1;
    const start = net.outStart[node]!,
      end = net.outStart[node + 1]!;
    const options = end - start - 1;
    if (options <= 0) return back;
    let pick = Math.floor(random(car) * options);
    for (let i = start; i < end; i++) {
      const e = net.out[i]!;
      if (e === back) continue;
      if (pick-- === 0) return e;
    }
    return back;
  }

  private advance(net: TrafficNetwork, car: PreviewCar, step: number, real: number): void {
    car.age += real;
    car.mark = Math.max(0, car.mark - real);
    car.distance += net.speed[car.edge]! * car.pace * step;
    for (let hop = 0; car.distance >= net.length[car.edge]! && hop < MAX_HOPS_PER_FRAME; hop++) {
      car.distance -= net.length[car.edge]!;
      const into = car.next;
      if (into === (car.edge ^ 1)) car.mark = DEAD_END_MARK_S;
      car.prev = car.edge;
      car.edge = into;
      car.next = this.choose(car, into);
    }
    car.distance = Math.min(car.distance, net.length[car.edge]!);
  }

  /** Lane pose with the heading eased across each node, so a turn is one smooth arc. */
  private pose(net: TrafficNetwork, car: PreviewCar, lane: number): void {
    const e = car.edge,
      d = car.distance,
      len = net.length[e]!;
    const blend = Math.min(BLEND_M, len / 2);
    let heading = net.heading[e]!;
    if (car.next >= 0 && len - d < blend)
      heading += 0.5 * (1 - (len - d) / blend) * turnDelta(net, e, car.next);
    else if (car.prev >= 0 && d < blend)
      heading -= 0.5 * (1 - d / blend) * turnDelta(net, car.prev, e);
    const hx = Math.cos(heading),
      hz = Math.sin(heading);
    // Right of travel is (−hz, hx), as in the game traffic (traffic-path.ts).
    car.x = net.ax[e]! + net.ux[e]! * d - hz * lane;
    car.z = net.az[e]! + net.uz[e]! * d + hx * lane;
    car.hx = hx;
    car.hz = hz;
    car.tone = car.mark > 0 ? DEAD_END_TONE : net.tone[e]!;
  }
}
