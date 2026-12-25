// Adds up one window of play in numbers. Pure: no clock, no browser.
import { cellOf, MOST_CELLS, MOST_ERRORS, MOST_STUCK, type Tally } from './packet';

/** Frames slower than this count as slow, 1/s. */
const SLOW_FPS = 25;
/** A longer gap is a hidden tab or a blocked page, not a frame, s. */
const LONGEST_FRAME_S = 1;
/** Different squares and places kept in one window; a flight over the region crosses many. */
const MOST_KEPT = 600;
/** Reports about being stuck closer than this are one place, m. */
const SAME_PLACE_M = 10;
const MOST_COUNT = 10_000;
const MOST_NAMES = 24;

export interface Sample {
  /** `foot`, `car`, `heli`, … */
  mode: string;
  x: number;
  z: number;
  /** The player does something: keys, movement, a scene. */
  active: boolean;
}

export interface Collector {
  frame(dt: number, sample: Sample): void;
  deed(name: string): void;
  error(kind: string): void;
  /** A step this browser has never made before. */
  first(name: string): void;
  stuck(x: number, z: number, reason: string): void;
  /** Something worth sending has happened. */
  active(): boolean;
  /** The window so far. */
  tally(): Tally;
  reset(): void;
}

const round = (value: number, digits = 0): number => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

function add(counts: Map<string, number>, name: string): void {
  const known = counts.get(name);
  if (known === undefined && counts.size >= MOST_NAMES) return;
  counts.set(name, Math.min(MOST_COUNT, (known ?? 0) + 1));
}

export function createCollector(): Collector {
  const modes = new Map<string, number>();
  const deeds = new Map<string, number>();
  const errors = new Map<string, number>();
  /** Mode → square → seconds. Numbers as keys: this runs every frame. */
  const cells = new Map<string, Map<number, number>>();
  let firsts: string[] = [];
  let kept = 0;
  let places: [number, number, string, number][] = [];
  let seconds = 0;
  let slowSeconds = 0;
  let frames = 0;
  let isActive = false;

  const addCell = (mode: string, cell: number, dt: number): void => {
    let squares = cells.get(mode);
    if (!squares) cells.set(mode, (squares = new Map()));
    const known = squares.get(cell);
    if (known === undefined) {
      if (kept >= MOST_KEPT) return;
      kept++;
    }
    squares.set(cell, (known ?? 0) + dt);
  };

  return {
    frame(dt, { mode, x, z, active }) {
      if (!(dt > 0) || dt > LONGEST_FRAME_S) return;
      frames++;
      seconds += dt;
      if (dt > 1 / SLOW_FPS) slowSeconds += dt;
      if (!active) return;
      isActive = true;
      modes.set(mode, (modes.get(mode) ?? 0) + dt);
      const cell = cellOf(x, z);
      if (cell !== null) addCell(mode, cell, dt);
    },
    deed(name) {
      isActive = true;
      add(deeds, name);
    },
    error: kind => add(errors, kind),
    first: name => void firsts.push(name),
    stuck(x, z, reason) {
      if (cellOf(x, z) === null) return;
      const same = places.find(
        ([px, pz, why]) => why === reason && Math.hypot(px - x, pz - z) < SAME_PLACE_M,
      );
      if (same) same[3] = Math.min(MOST_COUNT, same[3] + 1);
      else if (places.length < MOST_KEPT) places.push([Math.round(x), Math.round(z), reason, 1]);
    },
    active: () => isActive || errors.size > 0 || firsts.length > 0,
    tally() {
      const squares: Tally['cells'] = [];
      for (const [mode, inMode] of cells)
        for (const [cell, s] of inMode) if (s >= 1) squares.push([cell, mode, round(s)]);
      squares.sort((a, b) => b[2] - a[2]);
      return {
        modes: Object.fromEntries([...modes].map(([name, s]) => [name, round(s)])),
        deeds: Object.fromEntries(deeds),
        cells: squares.slice(0, MOST_CELLS),
        stuck: [...places].sort((a, b) => b[3] - a[3]).slice(0, MOST_STUCK),
        fps: seconds > 0 ? [round(frames / seconds, 1), round(slowSeconds / seconds, 3)] : null,
        errors: Object.fromEntries([...errors].sort((a, b) => b[1] - a[1]).slice(0, MOST_ERRORS)),
        firsts: [...firsts],
      };
    },
    reset() {
      for (const map of [modes, deeds, errors, cells]) map.clear();
      places = [];
      firsts = [];
      kept = seconds = slowSeconds = frames = 0;
      isActive = false;
    },
  };
}
