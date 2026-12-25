// The player in a rowing boat, as a walk site: the city walker hands over while they are aboard.
// Climbing in, pushing off, rowing, and climbing out on a dry bank.
import { stepBoat, type BoatState } from '../../drive/boat-motion';
import type { PlayerInput, PlayerState } from '../../game/state';
import type { SitePose, WalkSite } from '../walk-site';

/** Lengths of the clips of the humans repository, s. */
const BOARD_S = 2.6;
const PUSH_S = 1.6;

export type BoatPhase = 'board' | 'push' | 'row' | 'exit' | 'done';

export interface BoatWorld {
  /** Water over the ground, m; ≤ 0 on land. */
  depth(x: number, z: number): number;
  /** Height of the floor boards of a boat there. */
  floorY(x: number, z: number): number;
}

export interface BoatSite extends WalkSite {
  readonly boat: BoatState;
  phase(): BoatPhase;
  /** The clip the body shows now. */
  moment(): { clip: 'boat_board' | 'row' | 'boat_exit'; timeS: number };
  /** Climb out and stand at `bank`. */
  disembark(bank: SitePose): void;
}

/** Where the push off the bank ends: this far back into the river, turned along it. */
export interface Launch {
  x: number;
  z: number;
  yaw: number;
}

export function createBoatSite(
  boat: BoatState,
  world: BoatWorld,
  shore: SitePose,
  launch: Launch | null,
): BoatSite {
  let phase: BoatPhase = 'board';
  let t = 0;
  let bank = shore;
  const from = { x: boat.x, z: boat.z, yaw: boat.yaw };

  const state = (input?: PlayerInput): PlayerState => ({
    x: boat.x,
    y: world.floorY(boat.x, boat.z),
    z: boat.z,
    // The rower faces the stern.
    yaw: boat.yaw + Math.PI,
    pitch: input?.pitch ?? 0,
    vy: 0,
    grounded: true,
    buttons: input?.buttons ?? 0,
    lastSeq: input?.seq ?? 0,
  });

  const pushOff = (): void => {
    if (!launch) return;
    const share = Math.min(1, t / PUSH_S);
    const ease = share * share * (3 - 2 * share);
    const turn = Math.atan2(Math.sin(launch.yaw - from.yaw), Math.cos(launch.yaw - from.yaw));
    boat.x = from.x + (launch.x - from.x) * ease;
    boat.z = from.z + (launch.z - from.z) * ease;
    boat.yaw = from.yaw + turn * ease;
  };

  return {
    calm: true,
    boat,
    phase: () => phase,
    moment() {
      if (phase === 'board') return { clip: 'boat_board', timeS: t };
      if (phase === 'exit' || phase === 'done') return { clip: 'boat_exit', timeS: t };
      return { clip: 'row', timeS: boat.stroke };
    },
    get: () => state(),
    tryEnter: () => false,
    step(input, dt) {
      t += dt;
      if (phase === 'board' && t >= BOARD_S) {
        phase = 'push';
        t = 0;
      } else if (phase === 'push') {
        pushOff();
        if (t >= PUSH_S) phase = 'row';
      } else if (phase === 'row') {
        stepBoat(boat, input.forward, input.strafe, dt, world.depth);
      } else if (phase === 'exit' && t >= BOARD_S) phase = 'done';
      return state(input);
    },
    disembark(to) {
      if (phase !== 'row') return;
      bank = to;
      phase = 'exit';
      t = 0;
      boat.speed = 0;
      boat.stroke = 0;
    },
    exit: () => (phase === 'done' ? bank : null),
    leave: () => bank,
    streetPose: () => bank,
    update: () => undefined,
    dispose: () => undefined,
  };
}
