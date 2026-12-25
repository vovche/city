// On-foot motion inside a school site: floor quads give the ground height (stairs are ramps),
// wall/solid boxes block the body and the bell `edge` barriers keep the walker on the yard until
// near the outer boundary, where leaving the site hands control back to the city walker.
import { BUTTON, type PlayerInput, type PlayerState } from '../game/state';
import { SCHOOL_SITE, worldDeltaToSchool, worldYToSchool, type SchoolWorld } from './school-world';
import { yardHeight } from './school-yard';

const WALK_SPEED_MPS = 4;
const RUN_SPEED_MPS = 7;
/** bell's player, in the school's own metres: its doorways and stairs are built around this body. */
const BODY = { radius: 0.35, height: 1.6 };
const STEP_LIMIT_LOCAL = 0.06;
const EXIT_BAND_M = 3.5;

export interface SchoolWalker {
  get(): PlayerState;
  /** Places the walker at a world pose, snapping to the floor nearest to `y`. */
  place(x: number, y: number, z: number, yaw: number): void;
  teleport(x: number, y: number, z: number, yaw: number): void;
  step(input: PlayerInput, dt: number): PlayerState;
}

const blank = (): PlayerState => ({
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  vy: 0,
  grounded: true,
  buttons: 0,
  lastSeq: 0,
});

export function createSchoolWalker(world: SchoolWorld): SchoolWalker {
  let lx = world.data.spawn.x;
  let ly = world.data.spawn.y;
  let lz = world.data.spawn.z;
  let state = blank();
  const body = { ...BODY, ...world.data.player };

  const sync = (): PlayerState => {
    const point = world.localToWorld(lx, lz);
    state.x = point.x;
    state.z = point.z;
    state.y = SCHOOL_SITE.baseY + (ly - SCHOOL_SITE.groundY) * SCHOOL_SITE.scale;
    state.grounded = true;
    state.vy = 0;
    return { ...state };
  };

  const place = (x: number, y: number, z: number, yaw: number): void => {
    const local = world.worldToLocal(x, z);
    const refLy = worldYToSchool(y);
    const found = world.floorAtLocal(local.x, local.z, refLy);
    lx = local.x;
    lz = local.z;
    ly = found ?? refLy;
    state = {
      ...blank(),
      x,
      y: SCHOOL_SITE.baseY + (ly - SCHOOL_SITE.groundY) * SCHOOL_SITE.scale,
      z,
      yaw,
    };
  };

  const tryLocal = (dlx: number, dlz: number): boolean => {
    const nx = lx + dlx;
    const nz = lz + dlz;
    const boundary = world.nearBoundaryLocal(lx, lz, EXIT_BAND_M / SCHOOL_SITE.scale);
    const ground = world.floorAtLocal(nx, nz, ly);
    if (ground === null) {
      if (!world.inBoundsLocal(nx, nz) || boundary) {
        lx = nx;
        lz = nz;
        ly = yardHeight(nx, nz) ?? ly;
        return true;
      }
      return false;
    }
    const blocked = world.blockedLocal(nx, ground, nz, body.radius, body.height, boundary);
    if (blocked) return false;
    lx = nx;
    lz = nz;
    ly = ground;
    return true;
  };

  return {
    get: () => sync(),
    place,
    teleport: place,
    step(input, dt) {
      const step = Math.min(Math.max(dt, 0), 0.05);
      let forward = Math.max(-1, Math.min(1, input.forward));
      let strafe = Math.max(-1, Math.min(1, input.strafe));
      const len = Math.hypot(forward, strafe);
      if (len > 1) {
        forward /= len;
        strafe /= len;
      }
      const sprint = (input.buttons & BUTTON.SPRINT) !== 0;
      const speed = sprint ? RUN_SPEED_MPS : WALK_SPEED_MPS;
      const sin = Math.sin(input.yaw);
      const cos = Math.cos(input.yaw);
      const dx = (-sin * forward + cos * strafe) * speed * step;
      const dz = (-cos * forward - sin * strafe) * speed * step;
      const local = worldDeltaToSchool(dx, dz);
      const length = Math.hypot(local.x, local.z);
      const count = Math.max(1, Math.ceil(length / STEP_LIMIT_LOCAL));
      const sx = local.x / count;
      const sz = local.z / count;
      for (let i = 0; i < count; i++) {
        if (!tryLocal(sx, sz)) {
          if (sx !== 0 || sz !== 0) {
            if (!tryLocal(sx, 0)) tryLocal(0, sz);
          }
          break;
        }
      }
      state.yaw = input.yaw;
      state.pitch = input.pitch ?? 0;
      state.buttons = input.buttons;
      state.lastSeq = input.seq;
      return sync();
    },
  };
}
