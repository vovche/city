// Where a person of the match belongs while the recording does not have them on the ice: on the
// bench, in the penalty box, or in the cabin before the match and in the breaks. Pure.
import type { HockeyInfo } from './hockey';

export type HockeyPost = 'ice' | 'bench' | 'box' | 'cabin';

/** Somebody gets up so long before the recording has them on the ice, s. */
const RISE_S = 3.2;
/** A break: the first one leaves after so long, and is back so long before the play, s. */
const LEAVE_S = 9;
const BACK_S = 62;
const FIRST_OUT_S = 1;
/** They go one after another, s. */
const APART_S = 0.9;

export function hockeyRota(
  { people, clock, boxes, samples }: HockeyInfo,
  /** Whether the recording has a person on the ice. */
  onIce: (row: number, t: number) => boolean,
) {
  const places = people.map(
    ({ team }, row) => people.slice(0, row).filter(p => p.team === team).length,
  );
  /** When nobody is needed: before the match, in the breaks, after the end. */
  const pauses = clock.flatMap(([from, , , , kind], i): [number, number][] => {
    if (kind !== 'break' && kind !== 'end') return [];
    return [[from + LEAVE_S, kind === 'end' ? Infinity : clock[i + 1]![0] - BACK_S]];
  });
  pauses.unshift([-1, FIRST_OUT_S]);
  const last = samples / 10 - 1;
  return {
    /** The number of a person in the team. */
    place: (row: number): number => places[row]!,
    /** `t` goes on past the end of the recording. */
    post(row: number, t: number): HockeyPost {
      const wait = places[row]! * APART_S;
      if (pauses.some(([from, to]) => t >= from + (from < 0 ? 0 : wait) && t < to + wait))
        return 'cabin';
      if (t < last && onIce(row, t)) return 'ice';
      if (boxes.some(([who, from, to]) => who === row && t >= from && t < to)) return 'box';
      return 'bench';
    },
    /** The same, for somebody who is not on the ice yet: who is called soon is on the way. */
    called: (row: number, t: number): boolean => t + RISE_S < last && onIce(row, t + RISE_S),
  };
}
export type HockeyRota = ReturnType<typeof hockeyRota>;
