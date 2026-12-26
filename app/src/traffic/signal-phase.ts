// The fixed programme of every traffic light: a pure function of the wall clock, so all players
// see the same lamps. Axis 0 and axis 1 are the two streets of a junction; a lone pedestrian
// signal has only axis 0, and axis 1's green is the walk time.

export type SignalColor = 'red' | 'amber' | 'green';

const GREEN_S = [22, 18] as const;
const AMBER_S = 3;
const ALL_RED_S = 2;
export const SIGNAL_CYCLE_S = GREEN_S[0] + GREEN_S[1] + 2 * (AMBER_S + ALL_RED_S);
/** Nobody steps off later than this before the other street's green ends, s. */
const CLEARING_S = 6;

const phaseAt = (timeS: number, offsetS: number): number =>
  (((timeS + offsetS) % SIGNAL_CYCLE_S) + SIGNAL_CYCLE_S) % SIGNAL_CYCLE_S;

const greenFrom = (axis: number): number => (axis === 0 ? 0 : GREEN_S[0] + AMBER_S + ALL_RED_S);

export function signalColor(timeS: number, offsetS: number, axis: number): SignalColor {
  const t = phaseAt(timeS, offsetS) - greenFrom(axis);
  if (t < 0) return 'red';
  const green = GREEN_S[axis as 0 | 1];
  return t < green ? 'green' : t < green + AMBER_S ? 'amber' : 'red';
}

/** May somebody step onto the street of `axis` now? */
export function mayWalk(timeS: number, offsetS: number, axis: number): boolean {
  const other = 1 - axis;
  const t = phaseAt(timeS, offsetS) - greenFrom(other);
  return t >= 0 && t < GREEN_S[other as 0 | 1] - CLEARING_S;
}
