// Adds packets to the sums of a day. Pure. Every list has a limit, so that no flood of invented
// names or places can grow the database.
import type { Packet } from '../../app/src/stats/packet';

const MOST_COUNTERS = 400;
const MOST_CELLS = 20_000;
const MOST_STUCK = 4_000;
/** Places of trouble are gathered on a grid of this size, m. */
const STUCK_GRID_M = 10;
/** Sessions shorter than this count as a look round, s. */
const PLAYED_S = 300;
/** Names that come from outside, each kind with a limit of its own. */
const MOST_OPEN_NAMES = 40;
/** Days after the first visit that are looked at. */
const RETURN_DAYS = [0, 1, 7, 30];

export type Counts = Record<string, number>;

export interface Sums {
  /** `opens`, `mode:car`, `deed:tow`, … */
  counters: Counts;
  /** `car:51234` → seconds. */
  cells: Counts;
  /** `push:570:360` → times. */
  stuck: Counts;
}

export const emptySums = (): Sums => ({ counters: {}, cells: {}, stuck: {} });

class Table {
  private size: number;
  constructor(
    private readonly counts: Counts,
    private readonly most: number,
  ) {
    this.size = Object.keys(counts).length;
  }
  add(key: string, n: number): void {
    if (!(n > 0)) return;
    if (!Object.hasOwn(this.counts, key)) {
      if (this.size >= this.most) return;
      this.size++;
    }
    this.sum(key, n);
  }
  /** For names nobody can check: a flood of them must not push out the real counters. */
  addOpen(kind: string, name: string): void {
    const key = `${kind}:${name}`;
    const known = Object.hasOwn(this.counts, key);
    const others = (): number =>
      Object.keys(this.counts).filter(other => other.startsWith(`${kind}:`)).length;
    this.add(known || others() < MOST_OPEN_NAMES ? key : `${kind}:other`, 1);
  }
  private sum(key: string, n: number): void {
    this.counts[key] = Math.round(((this.counts[key] ?? 0) + n) * 1000) / 1000;
  }
}

/** Adds one set of sums to another, for months and for the page. */
export function addSums(into: Sums, from: Sums): void {
  const limits = { counters: MOST_COUNTERS, cells: MOST_CELLS, stuck: MOST_STUCK };
  for (const part of ['counters', 'cells', 'stuck'] as const) {
    const table = new Table(into[part], limits[part]);
    for (const [key, n] of Object.entries(from[part])) table.add(key, n);
  }
}

export function addPackets(sums: Sums, packets: readonly Packet[]): void {
  const counters = new Table(sums.counters, MOST_COUNTERS);
  const cells = new Table(sums.cells, MOST_CELLS);
  const stuck = new Table(sums.stuck, MOST_STUCK);
  for (const packet of packets) {
    counters.add('packets', 1);
    if (packet.kind === 'open') {
      counters.add('opens', 1);
      counters.add(`page:${packet.page}`, 1);
      counters.add(`visit:${packet.visit}`, 1);
      counters.add(`device:${packet.device}`, 1);
      counters.add(`hour:${packet.hour}`, 1);
      if (packet.build) counters.addOpen('build', packet.build);
      if (packet.from) counters.addOpen('from', packet.from);
      if (packet.day !== null && RETURN_DAYS.includes(packet.day))
        counters.add(`day:${packet.day}`, 1);
      continue;
    }
    const { modes, deeds, errors, fps } = packet.tally;
    let played = 0;
    for (const [name, s] of Object.entries(modes)) {
      counters.add(`mode:${name}`, s);
      played += s;
    }
    counters.add('played', played);
    for (const [name, n] of Object.entries(deeds)) counters.add(`deed:${name}`, n);
    for (const [name, n] of Object.entries(errors)) counters.add(`error:${name}`, n);
    for (const name of packet.tally.firsts) counters.add(`first:${name}`, 1);
    // Means are kept as a sum and a weight: the time played.
    if (fps && played > 0) {
      counters.add(`fps:${packet.device}`, fps[0] * played);
      counters.add(`slow:${packet.device}`, fps[1] * played);
      counters.add(`fps-weight:${packet.device}`, played);
    }
    for (const [cell, mode, s] of packet.tally.cells) cells.add(`${mode}:${cell}`, s);
    for (const [x, z, reason, n] of packet.tally.stuck) {
      const near = (v: number): number => Math.round(v / STUCK_GRID_M) * STUCK_GRID_M;
      stuck.add(`${reason}:${near(x)}:${near(z)}`, n);
    }
    if (packet.kind !== 'tail') continue;
    const { seconds, loadS, end, last, cell, used } = packet.session;
    counters.add('sessions', 1);
    counters.add('session-seconds', seconds);
    counters.add(`end:${end}`, 1);
    counters.add(`last:${last}`, 1);
    for (const name of used) counters.add(`used:${name}`, 1);
    // Beside the seconds of the modes: how many sessions ended here.
    if (cell !== null) cells.add(`exit:${cell}`, 1);
    if (loadS === null) counters.add('never-loaded', 1);
    else {
      counters.add('loaded', 1);
      counters.add('load-seconds', loadS);
    }
    if (seconds >= PLAYED_S) counters.add('sessions-long', 1);
  }
}
