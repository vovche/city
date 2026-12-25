// On foot inside the lyceum: floors, stairs, walls and furniture from the plan. No running and no
// jumping: the place is calm.
import { BUTTON, type PlayerInput, type PlayerState } from '../../game/state';
import { stride } from '../indoor/stride';
import { toWorld } from './plan';
import { standAt } from './walkable';

export interface LyceumWalker {
  get(): PlayerState;
  /** `y` is the height above the ground floor. */
  place(u: number, v: number, y: number, yaw: number): void;
  step(input: PlayerInput, dt: number): PlayerState;
}

export function createLyceumWalker(floorY: number): LyceumWalker {
  let u = 0;
  let v = 0;
  let y = 0;
  let yaw = 0;
  let pitch = 0;
  let buttons = 0;
  let lastSeq = 0;
  const get = (): PlayerState => ({
    ...toWorld(u, v),
    y: floorY + y,
    yaw,
    pitch,
    vy: 0,
    grounded: true,
    buttons,
    lastSeq,
  });
  const move = (du: number, dv: number): boolean => {
    const height = standAt(u + du, v + dv, y);
    if (height === null) return false;
    u += du;
    v += dv;
    y = height;
    return true;
  };
  return {
    get,
    place(nu, nv, ny, heading) {
      u = nu;
      v = nv;
      y = ny;
      yaw = heading;
      pitch = 0;
    },
    step(input, dt) {
      const { dx, dz, count } = stride(input, dt);
      // Sliding along the plan's axes keeps a walker from sticking to a wall.
      for (let i = 0; i < count; i++) if (!move(dx, dz) && !move(dx, 0) && !move(0, dz)) break;
      yaw = input.yaw;
      pitch = input.pitch ?? 0;
      buttons = input.buttons & ~BUTTON.JUMP;
      lastSeq = input.seq;
      return get();
    },
  };
}
