// A short, local game encounter. Presenting the character's card is a deliberate action.
import type { Place } from './roadside';

export type Phase =
  | 'waiting'
  | 'approach'
  | 'card'
  | 'checking'
  | 'cleared'
  | 'enlisted'
  | 'duty'
  | 'released'
  | 'away';

export const CHECK_S = 2.2;
export const AGE_LIMIT = 25;
export const DROPS = 3;
export const UNLOAD_S = 1.65;
export const REACH_M = 5.2;
export const STILL_MPS = 0.75;
const ARRIVAL_S = 0.36;
const MEET_S = 8;
const ORDERS_S = 2.8;
const RESULT_S = 4;
const WAIT_S = 58;
const SHIFT_S = 120;

export interface EncounterState {
  phase: Phase;
  elapsed: number;
  stopped: number;
  waited: number;
  drop: Place | null;
  delivered: number;
  age: number;
}
export function newEncounter(): EncounterState {
  return { phase: 'waiting', elapsed: 0, stopped: 0, waited: 0, drop: null, delivered: 0, age: 0 };
}

export interface Visit {
  /** Within reach of the stop or parked officer, on the same level. */
  near: boolean;
  still: boolean;
  officerHere: boolean;
  presented: boolean;
  age: number;
  passed: boolean;
  metresToDrop: number;
}

export const inspecting = (phase: Phase) =>
  phase === 'waiting' || phase === 'approach' || phase === 'card' || phase === 'checking';

export function stepEncounter(state: EncounterState, visit: Visit, dt: number) {
  const change = (phase: Phase) => {
    state.phase = phase;
    state.elapsed = state.stopped = 0;
  };
  state.elapsed += dt;
  if (state.phase === 'away') return;
  if (state.phase === 'cleared' || state.phase === 'released') {
    if (state.elapsed >= RESULT_S) change('away');
    return;
  }
  if (state.phase === 'enlisted') {
    if (state.elapsed >= ORDERS_S) change('duty');
    return;
  }
  if (state.phase === 'duty') {
    if (state.elapsed >= SHIFT_S) {
      state.drop = null;
      change('released');
      return;
    }
    state.stopped =
      state.drop && visit.metresToDrop < REACH_M && visit.still ? state.stopped + dt : 0;
    if (state.stopped >= UNLOAD_S) {
      state.delivered++;
      state.stopped = 0;
      state.drop = null;
      if (state.delivered >= DROPS) change('released');
    }
    return;
  }
  state.waited += dt;
  if (visit.passed || (state.phase === 'waiting' && state.waited >= WAIT_S)) {
    change('away');
    return;
  }
  if (!visit.near || !visit.still) {
    if (state.phase !== 'waiting') change('waiting');
    state.stopped = 0;
    return;
  }
  state.stopped += dt;
  switch (state.phase) {
    case 'waiting':
      if (state.stopped >= ARRIVAL_S) change('approach');
      break;
    case 'approach':
      if (visit.officerHere) change('card');
      else if (state.elapsed >= MEET_S) change('away'); // never hold up a lane if the walk failed
      break;
    case 'card':
      if (!visit.officerHere) change('approach');
      else if (visit.presented) {
        state.age = visit.age;
        change('checking');
      }
      break;
    case 'checking':
      if (!visit.officerHere || state.age !== visit.age) change('approach');
      else if (state.elapsed >= CHECK_S) change(state.age > AGE_LIMIT ? 'enlisted' : 'cleared');
      break;
  }
}
