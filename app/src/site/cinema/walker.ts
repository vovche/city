// On foot inside the cinema, and sitting in its seats. No running, no jumping.
import { BUTTON, type PlayerInput, type PlayerState } from '../../game/state';
import { stride } from '../indoor/stride';
import { floorAt, mayStand, SEATS, seatNear, seatSpot, standOf, toLocal, toWorld } from './plan';

/** How fast the body takes a step of the hall, m/s. */
const CLIMB_MPS = 1.6;

export interface CinemaWalker {
  get(): PlayerState;
  place(u: number, v: number, yaw: number): void;
  step(input: PlayerInput, dt: number): PlayerState;
  /** Sits into the free seat within reach, or gets up; false when neither concerns. */
  toggleSeat(): boolean;
  seated(): boolean;
}

export function createCinemaWalker(
  floorY: number,
  /** Called on sitting down and on getting up. */
  onSeat: (seated: boolean) => void = () => {},
): CinemaWalker {
  let x = 0;
  let z = 0;
  let lift = 0;
  let yaw = 0;
  let pitch = 0;
  let buttons = 0;
  let lastSeq = 0;
  let seat = -1;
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
  const place = (u: number, v: number, heading: number): void => {
    ({ x, z } = toWorld(u, v));
    yaw = heading;
    lift = floorAt(v);
    pitch = 0;
  };
  const move = (dx: number, dz: number): boolean => {
    const { u, v } = toLocal(x + dx, z + dz);
    if (!mayStand(u, v)) return false;
    x += dx;
    z += dz;
    return true;
  };
  const rise = (): void => {
    if (seat < 0) return;
    const to = standOf(SEATS[seat]!);
    seat = -1;
    place(to.u, to.v, to.yaw);
    onSeat(false);
  };
  return {
    get,
    place(u, v, heading) {
      if (seat >= 0) onSeat(false);
      seat = -1;
      place(u, v, heading);
    },
    seated: () => seat >= 0,
    toggleSeat() {
      if (seat >= 0) {
        rise();
        return true;
      }
      const { u, v } = toLocal(x, z);
      const found = seatNear(u, v);
      if (found < 0) return false;
      const at = seatSpot(SEATS[found]!);
      place(at.u, at.v, at.yaw);
      seat = found;
      onSeat(true);
      return true;
    },
    step(input, dt) {
      if (seat >= 0) {
        if (input.forward !== 0 || input.strafe !== 0) rise();
      } else {
        const { dx, dz, count } = stride(input, dt);
        for (let i = 0; i < count; i++) if (!move(dx, dz) && !move(dx, 0) && !move(0, dz)) break;
        yaw = input.yaw;
        const goal = floorAt(toLocal(x, z).v);
        const most = CLIMB_MPS * Math.min(Math.max(dt, 0), 0.05);
        lift += Math.max(-most, Math.min(most, goal - lift));
      }
      pitch = input.pitch ?? 0;
      buttons = input.buttons & ~BUTTON.JUMP;
      lastSeq = input.seq;
      return get();
    },
  };
}
