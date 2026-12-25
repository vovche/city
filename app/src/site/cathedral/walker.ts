// On foot inside the cathedral: a flat floor, walls and furniture from the plan. No running and no
// jumping: the place is calm.
import { BUTTON, type PlayerInput, type PlayerState } from '../../game/state';
import { stride } from '../indoor/stride';
import { toLocal, toWorld, walkable } from './plan';

export const BODY_RADIUS = 0.3;

export interface CathedralWalker {
  get(): PlayerState;
  place(u: number, v: number, yaw: number): void;
  step(input: PlayerInput, dt: number): PlayerState;
}

export function createCathedralWalker(floorY: number): CathedralWalker {
  let u = 0;
  let v = 0;
  let yaw = 0;
  let pitch = 0;
  let buttons = 0;
  let lastSeq = 0;
  const get = (): PlayerState => ({
    ...toWorld(u, v),
    y: floorY,
    yaw,
    pitch,
    vy: 0,
    grounded: true,
    buttons,
    lastSeq,
  });
  const move = (du: number, dv: number): boolean => {
    if (!walkable(u + du, v + dv, BODY_RADIUS)) return false;
    u += du;
    v += dv;
    return true;
  };
  return {
    get,
    place(nu, nv, heading) {
      u = nu;
      v = nv;
      yaw = heading;
      pitch = 0;
    },
    step(input, dt) {
      const { dx, dz, count } = stride(input, dt);
      const here = toWorld(u, v);
      const there = toLocal(here.x + dx, here.z + dz);
      const su = there.u - u;
      const sv = there.v - v;
      // Sliding along the plan's own axes keeps a walker from sticking to a wall or a pier.
      for (let i = 0; i < count; i++) if (!move(su, sv) && !move(su, 0) && !move(0, sv)) break;
      yaw = input.yaw;
      pitch = input.pitch ?? 0;
      buttons = input.buttons & ~BUTTON.JUMP;
      lastSeq = input.seq;
      return get();
    },
  };
}
