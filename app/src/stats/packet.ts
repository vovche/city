// The packet of anonymous statistics: what the game sends and the server accepts. Shared by both, so
// it imports nothing. No ids, names, texts or addresses of players belong here.

export const PACKET_VERSION = 1;
/** Longest accepted packet, bytes. */
export const PACKET_MAX_BYTES = 4096;
export const MOST_CELLS = 30;
export const MOST_STUCK = 5;
export const MOST_ERRORS = 3;
const MOST_NAMES = 24;
/** A window is 5 minutes and up to 30 s of spread; a slow end may add a little, s. */
const LONGEST_WINDOW_S = 900;
const LONGEST_SESSION_S = 24 * 3600;
const MOST_COUNT = 10_000;

/** Side of a square of the activity map, m. */
export const CELL_M = 100;
/** Squares along one side of the map and its western and northern edge, m. */
export const CELLS_ACROSS = 320;
export const CELLS_FROM_M = -16_000;

const PAGES = ['start', 'drive', 'fly', 'build'] as const;
export type StatsPage = (typeof PAGES)[number];
const VISITS = ['new', 'back'] as const;
export type Visit = (typeof VISITS)[number];
const DEVICES = ['touch', 'desk'] as const;
export type Device = (typeof DEVICES)[number];
const ENDS = ['normal', 'crash'] as const;
export type SessionEnd = (typeof ENDS)[number];

export interface About {
  build: string;
  /** Version of the map; '' before it is known. */
  map: string;
  device: Device;
  quality: string;
}

/** What happened in a stretch of time; the lists are sorted, the most important first. */
export interface Tally {
  /** Seconds by mode: `foot`, `car`, `heli`, … */
  modes: Record<string, number>;
  deeds: Record<string, number>;
  /** Square, mode, seconds. */
  cells: [number, string, number][];
  /** x and z in metres, reason, times. */
  stuck: [number, number, string, number][];
  /** Mean frames per second and the share of time under 25. */
  fps: [number, number] | null;
  errors: Record<string, number>;
  /** Steps this browser has made for the first time ever: `moved`, `drove`, … */
  firsts: string[];
}

export interface SessionSummary {
  seconds: number;
  /** Seconds until the town could be played; null when it never was. */
  loadS: number | null;
  end: SessionEnd;
  /** What happened in the last minute; `calm` when nothing did. */
  last: string;
  /** The square the player left from. */
  cell: number | null;
  /** Modes and deeds of the whole session. */
  used: string[];
}

export interface Opening {
  page: StatsPage;
  visit: Visit;
  /** Days since the first visit, told once a day; null when it was told already. */
  day: number | null;
  /** Host that led here, `direct`, or null when the player came from another page of the game. */
  from: string | null;
  /** By the clock of the player, 0…23. */
  hour: number;
}

export type Packet = About & { v: typeof PACKET_VERSION } & (
    | ({ kind: 'open' } & Opening)
    | { kind: 'part'; tally: Tally }
    | { kind: 'tail'; tally: Tally; session: SessionSummary }
  );

/** The square of a place, or null outside the map. */
export function cellOf(x: number, z: number): number | null {
  const column = Math.floor((x - CELLS_FROM_M) / CELL_M);
  const row = Math.floor((z - CELLS_FROM_M) / CELL_M);
  const inside = column >= 0 && row >= 0 && column < CELLS_ACROSS && row < CELLS_ACROSS;
  return inside ? row * CELLS_ACROSS + column : null;
}

/** The north-western corner of a square, m. */
export const cellCorner = (cell: number): { x: number; z: number } => ({
  x: CELLS_FROM_M + (cell % CELLS_ACROSS) * CELL_M,
  z: CELLS_FROM_M + Math.floor(cell / CELLS_ACROSS) * CELL_M,
});

const NAME = /^[a-z][a-z-]{0,15}$/;
const HOST = /^[a-z0-9][a-z0-9.-]{0,59}$/;
/** The mark of a known browser is forgotten after this, days. */
export const VISIT_DAYS = 90;
const LABEL = /^[\w.+-]{0,40}$/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const within = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max;
const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && within(value, 1, MOST_COUNT);
const isName = (value: unknown): value is string => typeof value === 'string' && NAME.test(value);
const isLabel = (value: unknown): value is string => typeof value === 'string' && LABEL.test(value);
const oneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  values.includes(value as T);

function isRecord(
  value: unknown,
  most: number,
  valid: (value: unknown) => boolean,
): value is Record<string, number> {
  if (!isObject(value)) return false;
  const entries = Object.entries(value);
  return entries.length <= most && entries.every(([name, n]) => isName(name) && valid(n));
}

function isList(value: unknown, most: number, valid: (item: unknown[]) => boolean): boolean {
  return (
    Array.isArray(value) &&
    value.length <= most &&
    value.every(item => Array.isArray(item) && valid(item))
  );
}

const isNames = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= MOST_NAMES && value.every(isName);
const isCell = (value: unknown): value is number =>
  Number.isInteger(value) && within(value, 0, CELLS_ACROSS * CELLS_ACROSS - 1);
const isWhole = (value: unknown, max: number): value is number =>
  Number.isInteger(value) && within(value, 0, max);

const isSeconds = (value: unknown): value is number => within(value, 0, LONGEST_WINDOW_S);
const isPlace = (value: unknown): boolean =>
  Number.isInteger(value) && within(value, CELLS_FROM_M, -CELLS_FROM_M);

function readTally(value: unknown): Tally | null {
  if (!isObject(value)) return null;
  const { modes, deeds, cells, stuck, fps, errors, firsts } = value;
  const valid =
    isRecord(modes, MOST_NAMES, isSeconds) &&
    isRecord(deeds, MOST_NAMES, isCount) &&
    isRecord(errors, MOST_ERRORS, isCount) &&
    isNames(firsts) &&
    isList(
      cells,
      MOST_CELLS,
      ([cell, mode, s, ...rest]) =>
        isCell(cell) && isName(mode) && isSeconds(s) && rest.length === 0,
    ) &&
    isList(
      stuck,
      MOST_STUCK,
      ([x, z, reason, n, ...rest]) =>
        isPlace(x) && isPlace(z) && isName(reason) && isCount(n) && rest.length === 0,
    ) &&
    (fps === null ||
      (Array.isArray(fps) && fps.length === 2 && within(fps[0], 0, 500) && within(fps[1], 0, 1)));
  if (!valid) return null;
  // Only the known fields go on: anything else in the packet is dropped here.
  return {
    modes,
    deeds,
    errors,
    firsts,
    cells: cells as Tally['cells'],
    stuck: stuck as Tally['stuck'],
    fps: fps as Tally['fps'],
  };
}

function readSession(value: unknown): SessionSummary | null {
  if (!isObject(value)) return null;
  const { seconds, loadS, end, last, cell, used } = value;
  if (!within(seconds, 0, LONGEST_SESSION_S) || !oneOf(ENDS, end)) return null;
  if (loadS !== null && !within(loadS, 0, LONGEST_SESSION_S)) return null;
  if (!isName(last) || (cell !== null && !isCell(cell)) || !isNames(used)) return null;
  return { seconds, loadS, end, last, cell, used };
}

function readOpening({ page, visit, day, from, hour }: Record<string, unknown>): Opening | null {
  if (!oneOf(PAGES, page) || !oneOf(VISITS, visit) || !isWhole(hour, 23)) return null;
  if (day !== null && !isWhole(day, VISIT_DAYS)) return null;
  if (from !== null && !(typeof from === 'string' && HOST.test(from))) return null;
  return { page, visit, day, from, hour };
}

/** A packet made only of known and valid fields, or null. */
export function readPacket(value: unknown): Packet | null {
  if (!isObject(value) || value.v !== PACKET_VERSION) return null;
  const { build, map, device, quality, kind } = value;
  if (!isLabel(build) || !isLabel(map) || !oneOf(DEVICES, device) || !isLabel(quality)) return null;
  const about = { v: PACKET_VERSION, build, map, device, quality } as const;
  if (kind === 'open') {
    const opening = readOpening(value);
    return opening && { ...about, kind, ...opening };
  }
  const tally = readTally(value.tally);
  if (!tally) return null;
  if (kind === 'part') return { ...about, kind, tally };
  const session = kind === 'tail' ? readSession(value.session) : null;
  return session ? { ...about, kind: 'tail', tally, session } : null;
}

export function parsePacket(text: string): Packet | null {
  try {
    return readPacket(JSON.parse(text));
  } catch {
    return null;
  }
}
