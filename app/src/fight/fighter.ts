// One fighter of the arena: where they stand and what they are doing. Metres on the floor of the
// ring, y up; yaw 0 looks to +z and grows towards +x, as the bodies do. Pure.
import type { Button, MoveId } from './moves';

export const FPS = 60;
export const FRAME_S = 1 / FPS;
export const FULL_HEALTH = 160;
/** How long a pressed button waits for its turn, frames. */
const PATIENCE_F = 11;

export type Phase =
  /** Free to act: stands, steps, crouches, guards. */
  | 'ready'
  | 'attack'
  /** Reels from a blow, or holds the guard under one. */
  | 'reel'
  | 'guarding'
  | 'air'
  | 'down'
  | 'rise'
  /** Reaches for the other one, holds them, is held. */
  | 'grab'
  | 'hold'
  | 'held'
  /** The bout is over for them. */
  | 'out'
  | 'beaten'
  | 'proud'
  | 'salute';

/** What the hands on the keyboard ask for, as the fighter sees it. */
export interface Orders {
  /** 1 = to the other fighter, -1 = away from them. */
  forward: number;
  /** A step to the side: 1 = to the left hand, for one frame. */
  side: number;
  /** A leap, for one frame: 1 = forward, -1 = back. */
  dash: number;
  low: boolean;
  guard: boolean;
  /** Pressed in this very frame. */
  pressed: Button | null;
}
export const NO_ORDERS: Readonly<Orders> = {
  forward: 0,
  side: 0,
  dash: 0,
  low: false,
  guard: false,
  pressed: null,
};

export interface Fighter {
  x: number;
  z: number;
  yaw: number;
  /** Own way over the floor, m/s; what blows add fades by itself. */
  vx: number;
  vz: number;
  pushX: number;
  pushZ: number;
  /** In the air: how high the hips are over where they lie on the floor, m, and their speed. */
  y: number;
  vy: number;
  health: number;
  phase: Phase;
  /** Frames since the phase began; how many it takes, where that is known. */
  frames: number;
  lastsF: number;
  /** Counts the phases, so that the same one again is told from one that goes on. */
  acts: number;
  move: MoveId | null;
  /** Time of the recording the move, the fall or the way up is at, s. */
  clipS: number;
  /** Blows of the move that have landed or missed already. */
  spent: number;
  /** Has this move touched the other one? Only then a chain goes on early. */
  touched: boolean;
  low: boolean;
  guard: boolean;
  /** Frames a leap or a side step still takes, and where to. */
  dashF: number;
  dash: number;
  sideF: number;
  side: number;
  /** Has met the floor already in this flight: nothing reaches so low. */
  bounced: boolean;
  /** Lies, or falls, on the face. */
  prone: boolean;
  /** Blows taken in a row, and those of them in the air. */
  taken: number;
  juggled: number;
  /** Damage of the row, for the other one's counter. */
  takenDamage: number;
  waiting: { button: Button; stance: { forward: number; low: boolean }; leftF: number } | null;
  wins: number;
}

export function createFighter(): Fighter {
  return {
    x: 0,
    z: 0,
    yaw: 0,
    vx: 0,
    vz: 0,
    pushX: 0,
    pushZ: 0,
    y: 0,
    vy: 0,
    health: FULL_HEALTH,
    phase: 'ready',
    frames: 0,
    lastsF: 0,
    acts: 0,
    move: null,
    clipS: 0,
    spent: 0,
    touched: false,
    low: false,
    guard: false,
    dashF: 0,
    dash: 0,
    sideF: 0,
    side: 0,
    bounced: false,
    prone: false,
    taken: 0,
    juggled: 0,
    takenDamage: 0,
    waiting: null,
    wins: 0,
  };
}

export function enter(fighter: Fighter, phase: Phase, lastsF = 0): void {
  fighter.phase = phase;
  fighter.acts++;
  fighter.frames = 0;
  fighter.lastsF = lastsF;
  if (phase !== 'attack') fighter.move = null;
  if (phase !== 'ready') {
    fighter.dashF = fighter.sideF = 0;
    fighter.vx = fighter.vz = 0;
  }
  if (phase === 'ready') fighter.taken = fighter.juggled = fighter.takenDamage = 0;
}

/** Remembers a button pressed a moment too early. */
export function remember(fighter: Fighter, orders: Orders): void {
  const { waiting } = fighter;
  if (waiting && --waiting.leftF <= 0) fighter.waiting = null;
  if (orders.pressed)
    fighter.waiting = {
      button: orders.pressed,
      stance: { forward: orders.forward, low: orders.low },
      leftF: PATIENCE_F,
    };
}

/** Upright and on the feet: can be hit, held and pushed. */
export const stands = ({ phase }: Fighter): boolean =>
  phase !== 'air' && phase !== 'down' && phase !== 'rise' && phase !== 'out';

export const ahead = (yaw: number): [number, number] => [Math.sin(yaw), Math.cos(yaw)];

/** The difference of two directions, -π … π. */
export function turnTo(from: number, to: number): number {
  const turn = (to - from) % (2 * Math.PI);
  return turn > Math.PI ? turn - 2 * Math.PI : turn < -Math.PI ? turn + 2 * Math.PI : turn;
}
