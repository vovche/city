// On foot inside the planetarium, and lying back in its seats. No running, no jumping.
import { BUTTON, type PlayerInput, type PlayerState } from '../../game/state';
import { stride } from '../indoor/stride';
import { mayStand, SEATS, seatNear, seatSpot, standOf, toLocal, toWorld } from './plan';

export interface PlanetariumWalker {
  get(): PlayerState;
  place(u: number, v: number, yaw: number): void;
  step(input: PlayerInput, dt: number): PlayerState;
  /** Sits into the seat within reach; false when there is none or the player sits already. */
  sit(): boolean;
  seated(): boolean;
}

export function createPlanetariumWalker(
  floorY: number,
  /** Called on sitting down and on getting up. */
  onSeat: (seated: boolean) => void = () => {},
): PlanetariumWalker {
  let x = 0;
  let z = 0;
  let yaw = 0;
  let pitch = 0;
  let buttons = 0;
  let lastSeq = 0;
  let seat = -1;
  const get = (): PlayerState => ({
    x,
    y: floorY,
    z,
    yaw,
    pitch,
    vy: 0,
    grounded: true,
    buttons,
    lastSeq,
  });
  const put = (u: number, v: number, heading: number): void => {
    ({ x, z } = toWorld(u, v));
    yaw = heading;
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
    put(to.u, to.v, to.yaw);
    onSeat(false);
  };
  return {
    get,
    place(u, v, heading) {
      rise();
      put(u, v, heading);
    },
    seated: () => seat >= 0,
    sit() {
      if (seat >= 0) return false;
      const { u, v } = toLocal(x, z);
      const found = seatNear(u, v);
      if (found < 0) return false;
      const at = seatSpot(SEATS[found]!);
      put(at.u, at.v, at.yaw);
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
      }
      // The eyes look where they like from the seat too: the first-person view takes this heading.
      yaw = input.yaw;
      pitch = input.pitch ?? 0;
      buttons = input.buttons & ~BUTTON.JUMP;
      lastSeq = input.seq;
      return get();
    },
  };
}
