// Rules of the fictional encounter. A charge is settled only when the player leaves the office.
import type { ClipName } from '../render/avatars/people-clips';
import { ADULT_YEARS } from '../render/avatars/character-age';

export function mocking(clip: ClipName) {
  return clip === 'dance_chicken' || clip === 'six_seven' || clip === 'facepalm';
}

export const DRAFT_CHANCE = 0.05;
const FINE = 60;
export const charge = (cash: number) => Math.min(FINE, Math.max(0, cash));
export type Decision = 'fine' | 'draft';
export type IntakeStep =
  'caught' | 'escort' | 'board' | 'journey' | 'statement' | 'call' | 'decision' | 'left';

const CAUGHT_S = 1.65;
const WALK_LIMIT_S = 5.3;
export const BOARD_S = 1.7;
export const TRAVEL_S = 2.85;
const LOAD_TIMEOUT_S = 6;
const STATEMENT_S = 3.75;
const ARRIVAL_S = 2.6;
export const RESULT_S = 8;
const READ_S = 0.7;

export function intake(age: number, draw = Math.random) {
  const state = {
    phase: 'caught' as IntakeStep,
    elapsed: 0,
    decision: null as Decision | null,
  };
  function change(to: IntakeStep) {
    state.phase = to;
    state.elapsed = 0;
  }
  return {
    state,
    step(dt: number, atDoor: boolean, prepared: boolean, read: boolean) {
      if (dt <= 0) return;
      const t = (state.elapsed += dt);
      switch (state.phase) {
        case 'caught':
          if (t >= CAUGHT_S) change('escort');
          break;
        case 'escort':
          if ((atDoor && t >= 0.8) || t >= WALK_LIMIT_S) change('board');
          break;
        case 'board':
          if (t >= BOARD_S) change('journey');
          break;
        case 'journey':
          if ((prepared && t >= TRAVEL_S) || t >= LOAD_TIMEOUT_S) change('statement');
          break;
        case 'statement':
          if (t >= STATEMENT_S) {
            state.decision = age >= ADULT_YEARS && draw() < DRAFT_CHANCE ? 'draft' : 'fine';
            change(state.decision === 'fine' ? 'call' : 'decision');
          }
          break;
        case 'call':
          if (t >= ARRIVAL_S) change('decision');
          break;
        case 'decision':
          if ((read && t >= READ_S) || t >= RESULT_S) change('left');
          break;
      }
    },
  };
}
