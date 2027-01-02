// A recorded hockey match (tools/hockey/pack.py): who is where at a moment, in metres of the rink.
// The rink is seen as the stadium is built: x along the ice to the goal of the guests, z across it
// to the benches; yaw 0 looks along z. Pure.

export type HockeyKind =
  | 'pass' | 'dump' | 'shot' | 'slap' | 'tip' | 'poke' | 'faceoff' | 'save' | 'beaten' | 'watch' | 'cheer'; // prettier-ignore
/** When, who, what, and where the puck was; then how high a save is, or how long a cheer. */
export type HockeyAction = [
  t: number, row: number, kind: HockeyKind, x: number, y: number, more?: number,
]; // prettier-ignore
export type HockeyPhase = 'start' | 'play' | 'whistle' | 'foul' | 'goal' | 'break' | 'end';

export interface HockeyPerson {
  /** 0 the hosts, 1 the guests, 2 the officials. */
  team: number;
  number: number;
  goalie: boolean;
  /** Shoots left. */
  left: boolean;
}
export interface HockeyInfo {
  samples: number;
  slots: number;
  people: HockeyPerson[];
  /** From this second on: the period, the seconds played in it, whether the clock runs. */
  clock: [t: number, period: number, played: number, running: number, kind: HockeyPhase][];
  goals: { t: number; row: number; team: number }[];
  cuts: { t: number; row: number; goal: boolean }[];
  /** The penalty box: who, from, to, for what. */
  boxes: [row: number, from: number, to: number, what: string][];
  actions: HockeyAction[];
}

export const RINK = {
  halfX: 30.48,
  halfZ: 12.95,
  corner: 8.53,
  goalX: 27.13,
  blueX: 7.62,
  /** Half of the mouth, the height and the depth of a goal. */
  mouth: 0.915,
  crossbar: 1.22,
  deep: 1.02,
} as const;
/** Radius and half of the height of the puck, m. */
export const PUCK = { radius: 0.038, half: 0.0127 } as const;

const SKATER_HZ = 10;
const PUCK_HZ = 30;
const CELL = 6;
const PUCK_CELL = 6;
const NOBODY = 255;
/** A match starts every hour and a half of UTC. */
const EVERY_S = 5400;

export interface HockeyTime {
  t: number;
  over: boolean;
}
export function hockeyTime(now: number, { samples }: Pick<HockeyInfo, 'samples'>): HockeyTime {
  const t = (now / 1000) % EVERY_S;
  const end = (samples - 2) / SKATER_HZ;
  return { t: Math.min(t, end), over: t >= end };
}

export function hockeyClock(info: HockeyInfo, t: number) {
  const row = info.clock.findLast(c => c[0] <= t) ?? info.clock[0]!;
  const [from, period, played, running, kind] = row;
  const seconds = Math.floor(played + (running ? t - from : 0));
  const text = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const score = [0, 1].map(team => info.goals.filter(g => g.team === team && g.t <= t).length);
  return { from, period, kind, text, score: score as [number, number] };
}

/** The end a team shoots at, 1 for +x: the teams change ends after every period. */
export const attackOf = (team: number, period: number): number =>
  (team === 0 ? 1 : -1) * (period % 2 ? 1 : -1);

export interface IceSpot {
  x: number;
  z: number;
  yaw: number;
}
export interface IceMove extends IceSpot {
  /** Speed and its change along x and z, m/s and m/s². */
  vx: number;
  vz: number;
  ax: number;
  az: number;
}
export interface PuckSpot {
  x: number;
  y: number;
  z: number;
  /** Row of who leads it, or −1. */
  owner: number;
  seen: boolean;
}

/** Half of the span the speed is taken over, and the change of speed, s. */
const SPEED_S = 0.12;
const PUSH_S = 0.22;

export function hockey(skaters: ArrayBuffer, puck: ArrayBuffer, info: HockeyInfo) {
  const { samples, slots, people } = info;
  const stride = slots * CELL;
  if (skaters.byteLength !== samples * stride || puck.byteLength % PUCK_CELL)
    throw new Error('Invalid hockey match length');
  const view = new DataView(skaters);
  const track = new DataView(puck);
  const last = puck.byteLength / PUCK_CELL - 1;
  const slotOf = new Int16Array(people.length);
  let sample = -1;

  function seat(n: number): void {
    if (n === sample) return;
    sample = n;
    slotOf.fill(-1);
    for (let slot = 0; slot < slots; slot++) {
      const row = view.getUint8(n * stride + slot * CELL);
      if (row !== NOBODY) slotOf[row] = slot;
    }
  }
  const clampSample = (n: number): number => Math.min(samples - 1, Math.max(0, n));
  /** The cell of a person in a sample; where there is none, the one of `near`. */
  const cell = (row: number, n: number, near: number): number => {
    const slot = slotOf[row]!;
    const at = clampSample(n) * stride + slot * CELL;
    return view.getUint8(at) === row ? at : near;
  };
  const spot: IceSpot = { x: 0, z: 0, yaw: 0 };
  /** A smooth way through the samples around `t`. */
  function place(row: number, t: number): IceSpot {
    const f = Math.min(samples - 1, Math.max(0, t * SKATER_HZ));
    const n = Math.floor(f);
    const k = f - n;
    const base = clampSample(sample) * stride + slotOf[row]! * CELL;
    const b = cell(row, n, base);
    const c = cell(row, n + 1, b);
    const a = cell(row, n - 1, b);
    const d = cell(row, n + 2, c);
    const through = (o: number): number => {
      const [p0, p1, p2, p3] = [a, b, c, d].map(i => view.getInt16(i + o, true) / 100) as [
        number, number, number, number,
      ]; // prettier-ignore
      const bend = k * (2 * p0 - 5 * p1 + 4 * p2 - p3 + k * (3 * p1 - p0 - 3 * p2 + p3));
      return p1 + 0.5 * k * (p2 - p0 + bend);
    };
    spot.x = through(1);
    spot.z = -through(3);
    const from = view.getUint8(b + 5);
    const way = ((view.getUint8(c + 5) - from + 384) % 256) - 128;
    // Along x is a quarter of a turn from along z.
    spot.yaw = Math.PI / 2 + ((from + way * k) * Math.PI) / 128;
    return spot;
  }
  const speed = (row: number, t: number): [number, number] => {
    const { x, z } = place(row, t - SPEED_S);
    const on = place(row, t + SPEED_S);
    return [(on.x - x) / (2 * SPEED_S), (on.z - z) / (2 * SPEED_S)];
  };

  return {
    seek(t: number): void {
      seat(clampSample(Math.floor(t * SKATER_HZ)));
    },
    /** Whether the person is on the ice at the moment sought. */
    onIce: (row: number): boolean => slotOf[row]! >= 0,
    move(row: number, t: number, out: IceMove): IceMove {
      const [vx, vz] = speed(row, t);
      const [bx, bz] = speed(row, t - PUSH_S);
      const [fx, fz] = speed(row, t + PUSH_S);
      Object.assign(out, place(row, t));
      out.vx = vx;
      out.vz = vz;
      out.ax = (fx - bx) / (2 * PUSH_S);
      out.az = (fz - bz) / (2 * PUSH_S);
      return out;
    },
    puck(t: number, out: PuckSpot): PuckSpot {
      const f = Math.min(last, Math.max(0, t * PUCK_HZ));
      const n = Math.floor(f);
      const a = n * PUCK_CELL;
      const b = Math.min(last, n + 1) * PUCK_CELL;
      const [low, high] = [track.getUint8(a + 4), track.getUint8(b + 4)];
      // A puck that is thrown in again is not drawn on its way there.
      const k = high === NOBODY ? 0 : f - n;
      const mix = (o: number): number =>
        (track.getInt16(a + o, true) * (1 - k) + track.getInt16(b + o, true) * k) / 100;
      out.x = mix(0);
      out.z = -mix(2);
      out.seen = low !== NOBODY;
      out.y = out.seen ? (low * (1 - k) + high * k) / 50 : 0;
      const owner = track.getUint8(a + 5);
      out.owner = owner === NOBODY ? -1 : owner;
      return out;
    },
  };
}
export type HockeyReplay = ReturnType<typeof hockey>;
