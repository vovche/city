// Lay out an encounter on a loaded street. Nothing is pinned to a real address.
import type { RoadRow } from '../police/route';

export type Point = { x: number; z: number };
export type Heading = Point & { yaw: number };
export type Place = Heading & { y: number };
export type Encounter = 'gate' | 'van';
export type Post = {
  kind: Encounter;
  stop: Place;
  van: Place & { pitch: number; roll: number };
  guard: Place;
  opposite?: { stop: Place; guard: Place; patrol?: Post['van'] };
};

export const LANE_M = 1.65;
// Leave enough room on the right for a 2.55 m coach on an outer track.
export const PIVOT_M = 2.2;
export const ARM_M = PIVOT_M + LANE_M - 0.16;
const GUARD_M = PIVOT_M + 0.49;
export const VAN_LENGTH_M = 4.94;
export const VAN_WIDTH_M = 1.92;
const AXLE_M = 1.5;
const VAN_FORWARD_M = 5.9;
const MAX_SLOPE = 0.13;
const MAX_SKEW_RAD = 0.32;
const ROAD = /^(primary|secondary|tertiary|residential|unclassified|trunk)$/;
const JUNCTION_M = 10;
const SITES = 4;
const CURB_STEP_M = 0.073;
const PASSAGE_M = 1.65;
const TYRE_GAP_M = 0.065;
const CLEAR_PATH_M = VAN_WIDTH_M / 2 + PASSAGE_M;
const TRACK_M = 1.64;

export function offset(at: Heading, side: number, ahead: number): Point {
  const c = Math.cos(at.yaw),
    s = Math.sin(at.yaw);
  return { x: at.x + side * c - ahead * s, z: at.z - side * s - ahead * c };
}

export const range = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.z - q.z);

export function local(at: Heading, point: Point) {
  const dx = point.x - at.x,
    dz = point.z - at.z;
  const c = Math.cos(at.yaw),
    s = Math.sin(at.yaw);
  return { side: dx * c - dz * s, ahead: -dx * s - dz * c };
}

/** A clear ground sample, with optional road requirement. */
export type Ground = (point: Point, radius: number, road: boolean) => number | null;

/** Rank only the edges around the predicted stop. Avoid a full route graph for a single spot. */
function streets(roads: readonly RoadRow[], goal: Heading, driving: boolean) {
  const radius = driving ? 18 : 32;
  const hx = -Math.sin(goal.yaw),
    hz = -Math.cos(goal.yaw);
  const hits: (Heading & { score: number; usable: boolean })[] = [];
  for (const [kind, line] of roads) {
    if (!ROAD.test(kind)) continue;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!,
        b = line[i]!;
      const ax = a[0]!,
        az = a[1]!,
        bx = b[0]!,
        bz = b[1]!;
      if (
        goal.x < Math.min(ax, bx) - radius ||
        goal.x > Math.max(ax, bx) + radius ||
        goal.z < Math.min(az, bz) - radius ||
        goal.z > Math.max(az, bz) + radius
      )
        continue;
      const ex = bx - ax,
        ez = bz - az,
        squared = ex * ex + ez * ez;
      if (squared < 0.25) continue;
      const t = Math.max(0, Math.min(1, ((goal.x - ax) * ex + (goal.z - az) * ez) / squared));
      const x = ax + t * ex,
        z = az + t * ez;
      const d = (goal.x - x) ** 2 + (goal.z - z) ** 2;
      if (d > radius * radius) continue;
      const dot = (hx * ex + hz * ez) / Math.sqrt(squared);
      const yaw = dot < 0 ? Math.atan2(ex, ez) : Math.atan2(-ex, -ez);
      hits.push({
        x,
        z,
        yaw,
        score: d,
        usable: !driving || Math.abs(dot) >= Math.cos(MAX_SKEW_RAD),
      });
    }
  }
  hits.sort((a, b) => a.score - b.score);
  return hits
    .filter(
      a =>
        a.usable &&
        !hits.some(b => Math.abs(Math.cos(a.yaw - b.yaw)) < 0.84 && range(a, b) < JUNCTION_M),
    )
    .slice(0, SITES);
}

function layOut(kind: Encounter, at: Heading, ground: Ground): Post | null {
  const yaw = at.yaw;
  const lane = offset(at, LANE_M, 0);
  const y = ground(lane, 1, true);
  if (y === null || ground(offset(at, -LANE_M, 0), 1, true) === null) return null;
  const stop = { ...lane, y, yaw };
  for (const distance of [-8, 8]) {
    const approach = ground(offset(stop, 0, distance), 1, true);
    if (approach === null || Math.abs(approach - y) > Math.abs(distance) * MAX_SLOPE) return null;
  }
  // Pavements and streets may both be marked as asphalt. A step at the
  // kerb needs a clear walkway before the next possible parking bay.
  let seen = ground(offset(stop, 0, VAN_FORWARD_M), 0.17, true);
  let edge = Infinity;
  for (let lateral = 0.4; lateral <= 6; lateral += 0.4) {
    const sample = ground(offset(stop, lateral, VAN_FORWARD_M), 0.17, false);
    if (sample !== null && seen !== null && Math.abs(sample - seen) > CURB_STEP_M) {
      edge = lateral - 0.2;
      break;
    }
    seen = sample;
  }
  for (const side of [3.25, 3.95, 4.65, 5.38, 6.05]) {
    if (side + VAN_WIDTH_M / 2 > edge && side - edge < CLEAR_PATH_M) continue;
    const spot = offset(stop, side, VAN_FORWARD_M);
    const center = ground(spot, 1.05, false);
    if (center === null) continue;
    const atTyre = (s: number, f: number) =>
      ground(offset({ ...spot, yaw }, s, f), s ? 0.31 : 1, false);
    const nose = atTyre(0, AXLE_M),
      tail = atTyre(0, -AXLE_M);
    const right = atTyre(TRACK_M / 2, 0),
      left = atTyre(-TRACK_M / 2, 0);
    if (nose === null || tail === null || left === null || right === null) continue;
    const pitch = Math.atan((nose - tail) / (AXLE_M * 2)),
      roll = Math.atan((right - left) / TRACK_M);
    if (
      Math.abs(pitch) > MAX_SLOPE ||
      Math.abs(roll) > MAX_SLOPE ||
      Math.abs((nose + tail) / 2 - center) > 0.11
    )
      continue;
    let contacts = true;
    for (const s of [-1, 1])
      for (const f of [-1, 1]) {
        const corner = atTyre((s * TRACK_M) / 2, f * AXLE_M);
        const plane = center + (s * (right - left)) / 2 + (f * (nose - tail)) / 2;
        if (corner === null || Math.abs(corner - plane) > TYRE_GAP_M) contacts = false;
      }
    if (!contacts) continue;
    const home = offset(
      stop,
      kind === 'gate' ? GUARD_M : side - 1.42,
      kind === 'gate' ? -0.95 : VAN_FORWARD_M - 1,
    );
    const foot = ground(home, 0.38, false);
    if (foot === null || Math.abs(foot - y) > 1.1) continue;
    return {
      kind,
      stop,
      van: { ...spot, y: center, yaw, pitch, roll },
      guard: { ...home, y: foot, yaw: yaw + Math.PI },
    };
  }
  return null;
}

export function roadside(
  roads: readonly RoadRow[],
  player: Heading,
  driving: boolean,
  speed: number,
  kind: Encounter,
  ground: Ground,
  available?: (post: Post) => boolean,
) {
  const lead = driving ? Math.max(58, 4.2 * speed) : 26;
  for (const shift of driving ? [0, 9, 18, -6, 27] : [0, 12]) {
    const goal = { ...offset(player, 0, lead + shift), yaw: player.yaw };
    for (const edge of streets(roads, goal, driving)) {
      if (range(edge, player) < lead * 0.68) continue;
      const post = layOut(kind, edge, ground);
      if (!post) continue;
      if (kind === 'gate') {
        // A second lane has its own attendant and barrier. A tight verge may
        // fit the officer but leave no safe place to park a patrol car.
        const yaw = edge.yaw + Math.PI;
        const farLane = offset(edge, -LANE_M, 0);
        const y = ground(farLane, 1, true);
        if (y === null || Math.abs(y - post.stop.y) > 0.48) continue;
        const stop = { ...farLane, y, yaw };
        const home = offset(stop, GUARD_M, -0.95);
        const foot = ground(home, 0.38, false);
        if (foot === null || Math.abs(foot - y) > 1.1) continue;
        const patrol = layOut(kind, { ...edge, yaw }, ground)?.van;
        post.opposite = { stop, guard: { ...home, y: foot, yaw: edge.yaw }, patrol };
      }
      if (!available || available(post)) return post;
    }
  }
  return null;
}

/** Find the next accessible verge when the current delivery is complete.
 * Try bends before shortening the leg. The marker itself is non-solid. */
export function delivery(from: Heading, ground: Ground): Place | null {
  for (const d of [23, 17, 12]) {
    for (const angle of [0, 0.21, -0.21, 0.5, -0.5, 0.9, -0.9, 1.57, -1.57, Math.PI]) {
      const head = { ...from, yaw: from.yaw + angle };
      const end = offset(head, 0, d);
      const y = ground(end, 0.7, true);
      if (y === null) continue;
      let clear = true;
      for (let f = 3; f < d; f += 3)
        if (ground(offset(head, 0, f), 0.66, true) === null) {
          clear = false;
          break;
        }
      if (!clear) continue;
      const edge = offset(head, 1.72, d);
      const verge = ground(edge, 0.58, false);
      return verge === null || Math.abs(verge - y) > 0.34
        ? { ...end, y, yaw: head.yaw }
        : { ...edge, y: verge, yaw: head.yaw };
    }
  }
  return null;
}
