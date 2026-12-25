// On-foot physics for the Okhtyrka city: terrain following, slopes that slide, wading in the
// shallow river edge, building and parked-car collision, plus the safe exit placement search.
// Pure of Babylon and DOM so unit tests can drive it with synthetic surfaces.
import { BUTTON, type PlayerInput, type PlayerState } from '../game/state';
import { boxDistance, boxFromPose, type CityCollision, type GroundBox } from './city-collision';
import type { WaterField } from './water-field';

/** Walker capsule radius against buildings and cars, m (player radius 0.35 + margin). */
export const WALKER_RADIUS_M = 0.38;
/** Feet lift over the DEM grid, m (matches the road/asphalt overlay). */
export const GROUND_LIFT_M = 0.12;
/** Sole clearance above a ray-picked rendered road/sidewalk/dirt surface, m. */
export const SOLE_SURFACE_LIFT_M = 0.01;
export const WALK_SPEED_MPS = 4;
export const RUN_SPEED_MPS = 7;
export const JUMP_SPEED_MPS = 4;
/** Somebody who stands gathers this long before the jump, s; runners leap at once. */
export const JUMP_WINDUP_S = 0.1;
export const GRAVITY_MPS2 = 14;
export const MAX_FALL_SPEED_MPS = 20;
/**
 * Deepest water the walker may wade into, m (feet stay on the river bed, never on the surface).
 * The generator carves the river channel ~1 m below the water at the edge (no sub-0.45 m shelf),
 * so the wade limit sits above that edge depth: the hero steps into the shallow edge and stops
 * where the channel gets deeper.
 */
export const WADE_MAX_DEPTH_M = 1.25;
/** Exit placement keeps the hero out of the river: only a thin splash at the bank is allowed, m. */
export const EXIT_MAX_WATER_DEPTH_M = 0.25;
/** How far the hero may wade into the water from the shoreline, m (never crosses the river). */
export const WADE_REACH_M = 3;
/** Slopes steeper than this slide the walker downhill (about 32°). */
export const SLIDE_SLOPE_TAN = Math.tan((32 * Math.PI) / 180);
/** Slopes steeper than this cannot be climbed (about 42°). */
export const MAX_CLIMB_TAN = Math.tan((42 * Math.PI) / 180);
/** Steepest bank an exit placement accepts (about 30°). */
export const MAX_EXIT_SLOPE_TAN = Math.tan((30 * Math.PI) / 180);
export const SLIDE_ACCEL_MPS2 = 9;
export const MAX_SLIDE_SPEED_MPS = 9;
/** Terrain drop below the feet that turns a grounded walk into a fall, m. */
export const SNAP_GROUND_M = 0.6;
/** Wading slows the walker to this fraction of the land speed. */
const WADE_SPEED_FACTOR = 0.55;
/** A stick pushed less than this is a player who stands. */
const STANDING_INPUT = 0.3;

export interface CarFootprint {
  x: number;
  z: number;
  yaw: number;
  halfLength: number;
  halfWidth: number;
}

function blankState(): PlayerState {
  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    vy: 0,
    grounded: true,
    buttons: 0,
    lastSeq: 0,
  };
}

export interface CityWalker {
  /** Current state copy (what the camera, streamer and debug API read). */
  get(): PlayerState;
  /** Ground height with the walker's lift at (x, z). */
  groundAt(x: number, z: number): number;
  /** Places the walker standing on the terrain at (x, z). */
  place(x: number, z: number, yaw: number): void;
  /** Debug teleport: y near the terrain snaps to the ground, higher y keeps the fall. */
  teleport(x: number, y: number, z: number, yaw: number): void;
  /** Advances one fixed tick; returns a fresh state object (previous states stay intact). */
  step(input: PlayerInput, dt: number): PlayerState;
}

/** Surface gradient (rise per metre) of the walkable ground (terrain or bridge deck). */
function walkGradient(
  collision: CityCollision,
  x: number,
  z: number,
): { gx: number; gz: number; slope: number } {
  const step = 1.5;
  const gx = (collision.walkHeight(x + step, z) - collision.walkHeight(x - step, z)) / (2 * step);
  const gz = (collision.walkHeight(x, z + step) - collision.walkHeight(x, z - step)) / (2 * step);
  return { gx, gz, slope: Math.hypot(gx, gz) };
}

export function createCityWalker(
  collision: CityCollision,
  water: WaterField,
  surfaceYAt?: (x: number, z: number) => number | null,
): CityWalker {
  const state = blankState();
  let slideVx = 0;
  let slideVz = 0;
  /** Last dry point before entering water; bounds wading to a few metres from the shore. */
  let waterEntry: { x: number; z: number } | null = null;

  const groundAt = (x: number, z: number): number => {
    const surfaceY = surfaceYAt?.(x, z);
    if (surfaceY !== null && surfaceY !== undefined) return surfaceY + SOLE_SURFACE_LIFT_M;
    return collision.walkHeight(x, z) + GROUND_LIFT_M;
  };
  const depthAt = (x: number, z: number): number => {
    const surface = water.surfaceAt(x, z);
    if (surface === null) return 0;
    return Math.max(0, surface - collision.walkHeight(x, z));
  };

  const placeWalker = (x: number, z: number, yaw: number): void => {
    state.x = x;
    state.z = z;
    state.y = groundAt(x, z);
    state.yaw = yaw;
    state.pitch = 0;
    state.vy = 0;
    state.windup = 0;
    state.grounded = true;
    state.buttons = 0;
    slideVx = 0;
    slideVz = 0;
    waterEntry = null;
  };

  return {
    groundAt,
    get: () => ({ ...state }),
    place: placeWalker,
    teleport(x, y, z, yaw) {
      placeWalker(x, z, yaw);
      if (Number.isFinite(y)) {
        const ground = groundAt(x, z);
        if (y > ground + SNAP_GROUND_M) {
          state.y = y;
          state.grounded = false;
        }
      }
    },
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
      const wading = depthAt(state.x, state.z) > 0;
      const speed = (sprint ? RUN_SPEED_MPS : WALK_SPEED_MPS) * (wading ? WADE_SPEED_FACTOR : 1);
      const sin = Math.sin(input.yaw);
      const cos = Math.cos(input.yaw);
      let dx = (-sin * forward + cos * strafe) * speed * step;
      let dz = (-cos * forward - sin * strafe) * speed * step;

      // Slopes: cancel the uphill part of a step that is too steep to climb, and let steeper
      // bank slopes slide the walker downhill while grounded.
      const gradient = walkGradient(collision, state.x, state.z);
      if (state.grounded && gradient.slope > 1e-4) {
        if (gradient.slope > MAX_CLIMB_TAN) {
          const uphill = dx * gradient.gx + dz * gradient.gz;
          if (uphill > 0) {
            const factor = uphill / (gradient.slope * gradient.slope);
            dx -= factor * gradient.gx;
            dz -= factor * gradient.gz;
          }
        }
        if (gradient.slope > SLIDE_SLOPE_TAN) {
          slideVx += (-gradient.gx / gradient.slope) * SLIDE_ACCEL_MPS2 * step;
          slideVz += (-gradient.gz / gradient.slope) * SLIDE_ACCEL_MPS2 * step;
          const slide = Math.hypot(slideVx, slideVz);
          if (slide > MAX_SLIDE_SPEED_MPS) {
            slideVx = (slideVx / slide) * MAX_SLIDE_SPEED_MPS;
            slideVz = (slideVz / slide) * MAX_SLIDE_SPEED_MPS;
          }
          dx += slideVx * step;
          dz += slideVz * step;
        } else {
          const decay = Math.exp(-8 * step);
          slideVx *= decay;
          slideVz *= decay;
        }
      } else {
        slideVx = 0;
        slideVz = 0;
      }

      // Water: wade a few metres into the shallow edge; never deeper than WADE_MAX_DEPTH_M and
      // never farther than WADE_REACH_M from the dry shore, so the river cannot be crossed.
      const wasWading = depthAt(state.x, state.z) > 0;
      if (!wasWading) waterEntry = null;
      const entry = waterEntry ?? { x: state.x, z: state.z };
      const canGo = (x: number, z: number): boolean => {
        const depth = depthAt(x, z);
        if (depth > WADE_MAX_DEPTH_M) return false;
        if (depth > 0 && Math.hypot(x - entry.x, z - entry.z) > WADE_REACH_M) return false;
        return true;
      };
      let moveX = dx;
      let moveZ = dz;
      if (!canGo(state.x + moveX, state.z + moveZ)) {
        if (canGo(state.x + moveX, state.z)) moveZ = 0;
        else if (canGo(state.x, state.z + moveZ)) moveX = 0;
        else {
          moveX = 0;
          moveZ = 0;
        }
      }
      const beforeX = state.x;
      const beforeZ = state.z;
      let nx = state.x + moveX;
      let nz = state.z + moveZ;
      // Never leave the terrain grid (its edge is the map edge).
      const bounds = collision.bounds();
      nx = Math.min(Math.max(nx, bounds.minX + 1), bounds.maxX - 1);
      nz = Math.min(Math.max(nz, bounds.minZ + 1), bounds.maxZ - 1);
      const resolved = collision.collideCircle(nx, nz, WALKER_RADIUS_M);
      state.x = resolved.x;
      state.z = resolved.z;
      if (depthAt(state.x, state.z) > 0) {
        if (!waterEntry) waterEntry = { x: beforeX, z: beforeZ };
      } else {
        waterEntry = null;
      }

      const ground = groundAt(state.x, state.z);
      const jumpEdge = (input.buttons & BUTTON.JUMP) !== 0 && (state.buttons & BUTTON.JUMP) === 0;
      if (!state.grounded) state.windup = 0;
      else {
        const gathering = (state.windup ?? 0) > 0;
        if (gathering) state.windup = Math.max(0, state.windup! - step);
        else if (jumpEdge) state.windup = len > STANDING_INPUT ? 0 : JUMP_WINDUP_S;
        if ((gathering || jumpEdge) && !((state.windup ?? 0) > 1e-6)) {
          state.windup = 0;
          state.vy = JUMP_SPEED_MPS;
          state.grounded = false;
        }
      }
      if (state.grounded) {
        if (state.y - ground > SNAP_GROUND_M) {
          state.grounded = false;
          state.vy = 0;
        } else {
          state.y = ground;
          state.vy = 0;
        }
      }
      if (!state.grounded) {
        state.vy = Math.max(state.vy - GRAVITY_MPS2 * step, -MAX_FALL_SPEED_MPS);
        state.y += state.vy * step;
        if (state.y <= ground) {
          state.y = ground;
          state.vy = 0;
          state.grounded = true;
        }
      }

      state.yaw = input.yaw;
      state.pitch = input.pitch ?? 0;
      state.buttons = input.buttons;
      state.lastSeq = input.seq;
      return { ...state };
    },
  };
}

/**
 * Finds walkable ground next to the driver door first, then the rest of the car perimeter.
 * Rejects spots inside buildings or other cars, in the river (deeper than wading) and on steep
 * banks; returns null when nothing within reach is safe.
 */
export function findExitPlacement(
  collision: CityCollision,
  water: WaterField | null,
  car: CarFootprint,
  maxDistance = 5,
): { x: number; z: number; yaw: number } | null {
  const carBox: GroundBox = boxFromPose(car.x, car.z, car.yaw, car.halfLength, car.halfWidth);
  const cos = Math.cos(car.yaw);
  const sin = Math.sin(car.yaw);
  /** Local (+x right, +z rear; forward is −z) to world. */
  const toWorld = (lx: number, lz: number): { x: number; z: number } => ({
    x: car.x + lx * cos + lz * sin,
    z: car.z - lx * sin + lz * cos,
  });
  const candidates: { lx: number; lz: number }[] = [];
  const sideOffsets = [0.55, 0.85, 1.2, 1.65, 2.2, 2.8, 3.5];
  const alongOffsets = [0, -0.45, 0.45, -0.95, 0.95];
  // Driver door is on the left of the car (−x); try it first, closest to the seat.
  for (const off of sideOffsets) {
    for (const along of alongOffsets) {
      if (off > maxDistance) continue;
      candidates.push({ lx: -(car.halfWidth + off), lz: along });
    }
  }
  // Then the passenger side, front and rear (parallel parking against a kerb/wall).
  for (const off of sideOffsets) {
    for (const along of alongOffsets) {
      if (off > maxDistance) continue;
      candidates.push({ lx: car.halfWidth + off, lz: along });
    }
  }
  for (const off of sideOffsets) {
    if (off > maxDistance) continue;
    candidates.push({ lx: -0.55, lz: -(car.halfLength + off) });
    candidates.push({ lx: 0.55, lz: -(car.halfLength + off) });
    candidates.push({ lx: 0, lz: -(car.halfLength + off) });
    candidates.push({ lx: 0, lz: car.halfLength + off });
  }
  const bounds = collision.bounds();
  const radius = WALKER_RADIUS_M + 0.1;
  for (const local of candidates) {
    const { x, z } = toWorld(local.lx, local.lz);
    if (x < bounds.minX + 2 || x > bounds.maxX - 2 || z < bounds.minZ + 2 || z > bounds.maxZ - 2)
      continue;
    if (boxDistance(carBox, x, z) < radius) continue;
    const gradient = walkGradient(collision, x, z);
    if (gradient.slope > MAX_EXIT_SLOPE_TAN) continue;
    if (water) {
      const surface = water.surfaceAt(x, z);
      if (surface !== null && surface - collision.walkHeight(x, z) > EXIT_MAX_WATER_DEPTH_M)
        continue;
    }
    if (!collision.isClear(x, z, radius)) continue;
    return { x, z, yaw: car.yaw };
  }
  return null;
}
