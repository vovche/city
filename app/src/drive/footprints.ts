// Where the feet of the player leave prints: soft ground by what it is made of, and the moment a
// sole comes down. Pure.
import type { SurfaceKind } from './surface-kind';

export type PrintKind = 'snow' | 'soil' | 'mud';

/** Wetter than this, loose earth is mud and the ground gives way under grass. */
const MUD_FROM_WET = 0.4;

export interface Underfoot {
  surface: SurfaceKind | null;
  /** Slabs of a pavement: the streets are cleared of snow, the pavements are not. */
  paving: boolean;
  winter: boolean;
  /** 0 dry … 1 rain */
  wet: number;
}

/** What a sole presses into there; null where the ground stays as it is. */
export function printKind({ surface, paving, winter, wet }: Underfoot): PrintKind | null {
  if (surface === null) return null;
  if (winter) return surface === 'asphalt' && !paving ? null : 'snow';
  if (surface === 'mud') return 'mud';
  const soaked = wet > MUD_FROM_WET;
  if (surface === 'dirt') return soaked ? 'mud' : 'soil';
  return soaked && (surface === 'grass' || surface === 'field') ? 'mud' : null;
}

/** One sole of a drawn body. */
export interface Sole {
  /** Middle of the sole, m. */
  x: number;
  y: number;
  z: number;
  /** Where the toes point; 0 looks to −z. */
  yaw: number;
  /** Height of its lowest part over where it stands, m. */
  lift: number;
}

/** A sole is off the ground above the first and on it below the second, m. */
const RAISED_M = 0.03;
const DOWN_M = 0.015;

/** Tells when each foot comes down: once for every time it was raised. */
export function createTread() {
  const raised = [false, false];
  return {
    /** True in the frame in which this foot comes down. */
    down(foot: 0 | 1, lift: number): boolean {
      if (lift > RAISED_M) raised[foot] = true;
      else if (lift < DOWN_M && raised[foot]) {
        raised[foot] = false;
        return true;
      }
      return false;
    },
    reset() {
      raised.fill(false);
    },
  };
}
