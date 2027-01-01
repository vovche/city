// The hang glider race under the Strimka Lan bridge of Kamianets: the course, what counts as flying
// under the bridge, the clock and the rivals. The rivals fly the same glider by the same laws as the
// player. Pure, unit tests fly it.
import { GLIDER, gliderOn, stepGlider } from '../drive/glider';
import { byLan, crossLan, LAN, lanPlace, type Point } from '../drive/strimka-lan';
import { LAN_COLUMN, liftAt } from '../drive/thermals';

/** Where the race begins: the edge of the cliff over the Smotrych, and the way the pilot looks. */
const START_ALONG_M = 195;
const START_WEST_M = -320;
/** The run goes this much to the west of straight across the canyon. */
const START_TURN = Math.PI / 3;
const towards = (along: number, west: number): { dx: number; dz: number } => {
  const o = byLan(0, 0);
  const p = byLan(along, west);
  const far = Math.hypot(p.x - o.x, p.z - o.z);
  return { dx: (p.x - o.x) / far, dz: (p.z - o.z) / far };
};
const yawOf = ({ dx, dz }: { dx: number; dz: number }): number => Math.atan2(-dx, -dz);
export const START = {
  ...byLan(START_ALONG_M, START_WEST_M),
  yaw: yawOf(towards(Math.cos(START_TURN), Math.sin(START_TURN))),
};

/** A ring left out costs so many seconds. */
export const MISSED_S = 3;
export const RING_RADIUS_M = 15;
/** The finish is a line across the canyon, this far down it from the bridge. */
export const FINISH_WEST_M = 190;

export interface Gate extends Point {
  kind: 'ring' | 'bridge' | 'finish';
  y: number;
  /** The way through it, as a unit vector. */
  dx: number;
  dz: number;
}

const COURSE = [
  ['ring', 238, -235, 35],
  ['ring', 226, -75, 36],
  ['bridge', (LAN.legsM[0] + LAN.legsM[1]) / 2, 0, 30],
  ['ring', 236, 95, 22],
  ['finish', 272, FINISH_WEST_M, 13],
] as const;

export const GATES: readonly Gate[] = COURSE.map(([kind, along, west, y], i) => {
  const [, a0, w0] = COURSE[i - 1] ?? ['', START_ALONG_M, START_WEST_M];
  // Bridge and finish stand straight across the canyon.
  const way = kind === 'ring' ? towards(along - a0, west - w0) : towards(0, 1);
  return { kind, ...byLan(along, west), y, ...way };
});
export const RINGS = GATES.filter(({ kind }) => kind === 'ring').length;

export interface Flyer extends Point {
  y: number;
}

/** True when the way from `a` to `b` goes through the ring. */
export function throughRing({ x, z, y, dx, dz }: Gate, a: Flyer, b: Flyer): boolean {
  const from = (a.x - x) * dx + (a.z - z) * dz;
  const to = (b.x - x) * dx + (b.z - z) * dz;
  if (from >= 0 || to < 0) return false;
  const t = from / (from - to);
  const at = (p: number, q: number): number => p + (q - p) * t;
  return Math.hypot(at(a.x, b.x) - x, at(a.y, b.y) - y, at(a.z, b.z) - z) < RING_RADIUS_M;
}

export type RaceNews = 'ring' | 'under' | 'over' | 'beside' | 'finish' | 'void';

export interface Race {
  timeS: number;
  /** Which of GATES have been passed. */
  passed: boolean[];
  /** Through the finish: with the bridge behind (`done`) or round it (`void`). */
  end: 'done' | 'void' | null;
}

export const createRace = (): Race => ({
  timeS: 0,
  passed: GATES.map(() => false),
  end: null,
});

const BRIDGE = GATES.findIndex(({ kind }) => kind === 'bridge');
const FINISH = GATES.length - 1;
export const ringsTaken = ({ passed }: Race): number =>
  passed.filter((was, i) => was && GATES[i]!.kind === 'ring').length;
/** The clock with the rings left out, s. */
export const totalS = (race: Race): number => race.timeS + (RINGS - ringsTaken(race)) * MISSED_S;

/** Moves the race on by one step of the flight. */
export function flyRace(race: Race, a: Flyer, b: Flyer, dt: number): RaceNews[] {
  if (race.end) return [];
  race.timeS += dt;
  const news: RaceNews[] = [];
  GATES.forEach((gate, i) => {
    if (gate.kind !== 'ring' || race.passed[i] || !throughRing(gate, a, b)) return;
    race.passed[i] = true;
    news.push('ring');
  });
  const west = lanPlace(b.x, b.z).west;
  const pass = crossLan(a, b);
  // Back from the west is only the way to another try.
  if (pass && west >= 0 && !race.passed[BRIDGE]) {
    race.passed[BRIDGE] = pass === 'under';
    news.push(pass);
  }
  if (west >= FINISH_WEST_M && lanPlace(a.x, a.z).west < FINISH_WEST_M) {
    race.passed[FINISH] = race.passed[BRIDGE]!;
    race.end = race.passed[BRIDGE] ? 'done' : 'void';
    news.push(race.end === 'done' ? 'finish' : 'void');
  }
  return news;
}

/** The gate to fly to now: a ring already behind is not worth turning for. */
export function nextGate(race: Race, at: Point): number {
  const { west } = lanPlace(at.x, at.z);
  if (!race.passed[BRIDGE] && west >= 0) return BRIDGE;
  const ahead = ({ x, z }: Gate) => lanPlace(x, z).west > west;
  const next = GATES.findIndex((gate, i) => !race.passed[i] && ahead(gate));
  return next < 0 ? FINISH : next;
}

export interface Rival {
  name: string;
  about: string;
  /** Stripes of the wing, from the middle out. */
  colours: readonly (readonly [number, number, number])[];
  /** How long the run to the edge takes, s, and where it begins: to the side and behind, m. */
  runS: number;
  asideM: number;
  behindM: number;
  /** Which side of the middle of the rings they keep to, m: nobody flies through another. */
  sideM: number;
  /** How far they push the nose down where there is height to spare, 0…1. */
  dive: number;
  /** Height they keep over the way to the next ring, m; less is braver. */
  spareM: number;
}

export const RIVALS: readonly Rival[] = [
  {
    name: 'Баба Галя',
    about: 'крило пошила з фіранок',
    colours: [
      [0.95, 0.55, 0.75],
      [1, 0.95, 0.9],
      [0.6, 0.8, 0.5],
    ],
    runS: 1.2,
    asideM: -12,
    behindM: 0,
    sideM: 5,
    dive: 0,
    spareM: 2,
  },
  {
    name: 'Дядько Льоня',
    about: 'бере з собою термос і бутерброд',
    colours: [
      [0.25, 0.55, 0.3],
      [0.85, 0.85, 0.8],
      [0.25, 0.55, 0.3],
    ],
    runS: 2.1,
    asideM: -23,
    behindM: 0,
    sideM: -5,
    dive: 0.3,
    spareM: 2,
  },
  {
    name: 'Чемпіонка Оксана',
    about: 'мружиться, бо так швидше',
    colours: [
      [0.1, 0.1, 0.14],
      [0.85, 0.1, 0.15],
      [0.1, 0.1, 0.14],
    ],
    runS: 4.4,
    asideM: -6,
    behindM: 14,
    sideM: 0,
    dive: 0.8,
    spareM: -2,
  },
];

export interface Pose extends Flyer {
  yaw: number;
  bank: number;
  speed: number;
}
export interface Flight {
  /** From the signal to the finish, s. */
  finishS: number;
  /** One pose every TRACK_DT_S, from the signal on. */
  poses: readonly Pose[];
}

export const TRACK_DT_S = 1 / 20;
/** They fly on a little past the finish and then out of sight, s. */
const GLIDE_ON_S = 4;
const LONGEST_S = 120;
/** Height of the edge they leave, m. */
const EDGE_Y_M = 44.6;
/** From where the player stands to that edge, m. */
const EDGE_RUN_M = 12;

/** Where a rival waits for the signal; the height is that of the ground there. */
export function rivalSpot({ asideM, behindM }: Rival): Point {
  const { x, z, yaw } = START;
  return {
    x: x + Math.cos(yaw) * asideM + Math.sin(yaw) * behindM,
    z: z - Math.sin(yaw) * asideM + Math.cos(yaw) * behindM,
  };
}

/** The whole flight of a rival, found before the race. */
export function rivalFlight(rival: Rival): Flight {
  const spot = rivalSpot(rival);
  const s = gliderOn(spot.x, EDGE_Y_M, spot.z, START.yaw);
  const poses: Pose[] = [];
  const keep = (): void => void poses.push({ ...s });
  // The run to the edge, a little way.
  const runM = EDGE_RUN_M + rival.behindM;
  for (let t = 0; t < rival.runS; t += TRACK_DT_S) {
    const share = (t / rival.runS) ** 2;
    s.x = spot.x - Math.sin(s.yaw) * runM * share;
    s.z = spot.z - Math.cos(s.yaw) * runM * share;
    keep();
  }
  s.flying = true;
  s.speed = GLIDER.slow;
  const race = createRace();
  race.timeS = poses.length * TRACK_DT_S;
  const still = {
    floorAt: () => -Infinity,
    liftAt: (x: number, y: number, z: number) => liftAt(x, y, z, () => 0, LAN_COLUMN),
    hit: () => null,
  };
  let since = 0;
  while (since < GLIDE_ON_S && race.timeS < LONGEST_S) {
    const gate = GATES[nextGate(race, s)]!;
    const past = race.end !== null;
    const tx = gate.x - gate.dz * rival.sideM;
    const tz = gate.z + gate.dx * rival.sideM;
    const want = past ? yawOf(gate) : Math.atan2(-(tx - s.x), -(tz - s.z));
    const off = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw));
    const strafe = Math.max(-1, Math.min(1, -off * 2.2));
    const far = Math.hypot(tx - s.x, tz - s.z);
    const spare = s.y - far / 11 - gate.y > rival.spareM;
    const a = { x: s.x, y: s.y, z: s.z };
    stepGlider(s, { forward: !past && spare ? rival.dive : 0, strafe }, still, TRACK_DT_S);
    if (past) since += TRACK_DT_S;
    else flyRace(race, a, s, TRACK_DT_S);
    keep();
  }
  return { finishS: race.end === 'done' ? totalS(race) : Infinity, poses };
}

/** Where a rival is at a moment of the race; null once they have flown away. */
export function poseAt({ poses }: Flight, timeS: number): Pose | null {
  const i = timeS / TRACK_DT_S;
  const a = poses[Math.floor(i)];
  const b = poses[Math.floor(i) + 1];
  if (!a || !b) return null;
  const t = i - Math.floor(i);
  const mix = (p: number, q: number): number => p + (q - p) * t;
  return {
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    z: mix(a.z, b.z),
    yaw: mix(a.yaw, b.yaw),
    bank: mix(a.bank, b.bank),
    speed: mix(a.speed, b.speed),
  };
}

/** The place among the rivals, from 1. */
export const placeOf = (timeS: number, flights: readonly Flight[]): number =>
  1 + flights.filter(({ finishS }) => finishS < timeS).length;

/** The place in the air now: by the way down the canyon. */
export function placeNow(at: Point, timeS: number, flights: readonly Flight[]): number {
  const mine = lanPlace(at.x, at.z).west;
  return (
    1 +
    flights.filter(flight => {
      const pose = poseAt(flight, timeS);
      return flight.finishS <= timeS || (pose !== null && lanPlace(pose.x, pose.z).west > mine);
    }).length
  );
}

export const seconds = (timeS: number): string => `${timeS.toFixed(1).replace('.', ',')} с`;
