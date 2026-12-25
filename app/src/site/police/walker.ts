// On foot inside the station, and sitting or lying on its furniture. No running, no jumping.
import { BUTTON, type PlayerInput, type PlayerState } from '../../game/state';
import { stride } from '../indoor/stride';
import { mayStand, toLocal, toWorld, type Openings, type Spot } from './plan';

export interface StationWalker {
  get(): PlayerState;
  /** `lift` is the height of the feet above the floor, as on a bunk. */
  place(u: number, v: number, yaw: number, lift?: number): void;
  step(input: PlayerInput, dt: number): PlayerState;
  /** Holds a place on furniture; the first step away goes to `stand` and calls `up`. */
  seat(at: Spot, lift: number, stand: Spot, up: () => void): void;
  stand(): void;
  seated(): boolean;
  readonly open: Openings;
}

export function createStationWalker(floorY: number): StationWalker {
  let x = 0;
  let z = 0;
  let lift = 0;
  let yaw = 0;
  let pitch = 0;
  let buttons = 0;
  let lastSeq = 0;
  let rise: (() => void) | null = null;
  const open: Openings = { staff: false, cell: false };
  const get = (): PlayerState => ({
    x,
    y: floorY + lift,
    z,
    yaw,
    pitch,
    vy: 0,
    grounded: true,
    buttons,
    lastSeq,
  });
  const place = (u: number, v: number, heading: number, up = 0): void => {
    ({ x, z } = toWorld(u, v));
    yaw = heading;
    lift = up;
    pitch = 0;
  };
  const move = (dx: number, dz: number): boolean => {
    const { u, v } = toLocal(x + dx, z + dz);
    if (!mayStand(u, v, open)) return false;
    x += dx;
    z += dz;
    return true;
  };
  const stand = (): void => {
    const up = rise;
    rise = null;
    up?.();
  };
  return {
    get,
    open,
    place(u, v, heading, up) {
      rise = null;
      place(u, v, heading, up);
    },
    seat(at, up, from, then) {
      stand();
      place(at.u, at.v, at.yaw, up);
      rise = () => {
        place(from.u, from.v, from.yaw);
        then();
      };
    },
    stand,
    seated: () => rise !== null,
    step(input, dt) {
      if (rise) {
        if (input.forward !== 0 || input.strafe !== 0) stand();
      } else {
        const { dx, dz, count } = stride(input, dt);
        for (let i = 0; i < count; i++) if (!move(dx, dz) && !move(dx, 0) && !move(0, dz)) break;
        yaw = input.yaw;
      }
      pitch = input.pitch ?? 0;
      buttons = input.buttons & ~BUTTON.JUMP;
      lastSeq = input.seq;
      return get();
    },
  };
}
