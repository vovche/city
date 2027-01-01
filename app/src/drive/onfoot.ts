// On-foot physics for the Okhtyrka city: terrain following, slopes that slide, wading and
// swimming, building and parked-car collision, plus the safe exit placement search.
// Pure of Babylon and DOM so unit tests can drive it with synthetic surfaces.
import { sit, type Plan } from './context/sit';
import { mantle } from './context/mantle';
import { jump } from './context/jump';
import {
  climbOver,
  climbRefusal,
  type ClimbPlan,
  type ClimbRefusal,
  type ClimbWay,
} from './context/climb-over';
import type { Roofs } from './climb-world';
import { footGrip, iceAt } from '../season/ice';
import { BUTTON, type PlayerInput, type PlayerState } from '../game/state';
import { boxDistance, boxFromPose, type CityCollision, type GroundBox } from './city-collision';
import {
  CLIMB_SPEED_MPS,
  climbLimit,
  climbYaw,
  deckOf,
  dropOf,
  footOf,
  type Ladder,
} from './climb';
import { floatY, SWIM_SPEED_MPS, SWIM_SPRINT_MPS, swims } from './swim';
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
/** Let the climber step over the last rung before a held control becomes a walk, s. */
const STEP_OFF_S = 0.3;
export const GRAVITY_MPS2 = 14;
export const MAX_FALL_SPEED_MPS = 20;
/** Exit placement keeps the hero out of the river: only a thin splash at the bank is allowed, m. */
export const EXIT_MAX_WATER_DEPTH_M = 0.25;
/** A walker this far below a bridge deck is under the bridge, not on it, m. */
const UNDER_DECK_M = 0.7;
/** The way itself does not rise more than this over the reach of a gradient, m. */
const DECK_RISE_M = 1.5;
/** Drawn ground this far over the terrain is a floor of its own, m. */
const BUILT_FLOOR_M = 0.6;
/** No bank is too steep this close to where one was last in the water, m: nobody is trapped. */
const BANK_REACH_M = 6;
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
  preferredExit?: { x: number; z: number } | undefined;
  x: number;
  y?: number;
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

/** What a walker above the street stands on and runs into (roof-walk.ts). */
export interface WalkerHeights {
  roofs?: Roofs;
  mantleBox?: import('./city-collision').GroundBox;
  deckEdges?: import('./context/support').VisitDeck;
  /** Height of the roof under the feet, not above `limit`; null over open ground. */
  floorAt(x: number, z: number, limit: number): number | null;
  push(x: number, z: number, radius: number, y: number): { x: number; z: number };
  /** The upper part of a car or a shed rises over `limit` there: a walker on it stops before it. */
  blocks?(x: number, z: number, limit: number): boolean;
}

/** Where a ride puts the walker after a tick. */
export type Ride = (
  input: PlayerInput,
  dt: number,
) => { x: number; y: number; z: number; yaw: number };

/** A landing after being in the air. */
export interface Fall {
  /** How far under the place left the walker landed, m. */
  drop: number;
  /** Into water. */
  wet: boolean;
}

/** A roof this far above the feet is stepped onto, m. */
const ROOF_STEP_M = 0.4;
/** Closer to the street than this, parked cars and walls stop a falling walker as usual, m. */
const STREET_REACH_M = 1.5;

/** Somebody who can not climb a wall reaches up for it this long, s, and this high, m. */
const REACH_UP_S = 0.45;
const REACH_UP_M = 2.05;

/** Roofs, sheds and cars to climb, and what a walker up there stands on. */
export interface Climbable {
  roofs: Roofs;
  heights(): WalkerHeights;
}

export interface CityWalker {
  /** What a jump would climb from here; null = it is an ordinary jump. */
  climbAhead(): ClimbWay | null;
  /** Why the last jump climbed nothing though something stands ahead, once. */
  takeRefusal(): ClimbRefusal | null;
  /** On the way over a fence, onto a roof or down from it. */
  clambering(): boolean;
  sit(): boolean;
  sitting(): boolean;
  seatYaw(): number;
  stand(immediate?: boolean): void;
  /** Stands the walker on a roof at height `y`. */
  placeAloft(x: number, y: number, z: number, yaw: number, heights: WalkerHeights): void;
  /** Hands the walker to something that moves them; `onGround`: a ride that stays in the streets. */
  mount(ride: Ride, onGround?: boolean): void;
  riding(): boolean;
  /** Takes hold of a fire ladder, at its foot or from its roof. */
  climb(ladder: Ladder, from: 'foot' | 'top', heights: WalkerHeights): void;
  climbing(): boolean;
  /** Lets go of the ladder: the way down is a fall. */
  letGo(): void;
  /** On a roof, on a ladder or on the way down from one. */
  aloft(): boolean;
  /** The landing since the last call, once. */
  takeFall(): Fall | null;
  /** Current state copy (what the camera, streamer and debug API read). */
  get(): PlayerState;
  /** Ground height with the walker's lift at (x, z). */
  /** `from`, the height of who asks, leaves out a deck that passes overhead. */
  groundAt(x: number, z: number, from?: number): number;
  /** Places the walker standing on the terrain at (x, z); `from` keeps them under a deck. */
  place(x: number, z: number, yaw: number, from?: number): void;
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
  feet: number,
): { gx: number; gz: number; slope: number } {
  const step = 1.5;
  const deck = collision.deckAt(x, z);
  const onDeck = deck !== null && feet >= deck - UNDER_DECK_M;
  // A floor of a building stands clear of the hill under it.
  if (!onDeck && feet > collision.heightAt(x, z) + BUILT_FLOOR_M) return { gx: 0, gz: 0, slope: 0 };
  const at = (px: number, pz: number): number => {
    const ground = collision.heightAt(px, pz);
    const next = collision.deckAt(px, pz);
    // Another storey does not tilt this one, nor does the drop beside a deck.
    if (next !== null && next <= feet + DECK_RISE_M) return Math.max(next, ground);
    return onDeck ? deck : ground;
  };
  const gx = (at(x + step, z) - at(x - step, z)) / (2 * step);
  const gz = (at(x, z + step) - at(x, z - step)) / (2 * step);
  return { gx, gz, slope: Math.hypot(gx, gz) };
}

export function createCityWalker(
  collision: CityCollision,
  water: WaterField,
  surfaceYAt?: (x: number, z: number, limit?: number) => number | null,
  bodyScale: () => number = () => 1,
  surveyHeight?: (x: number, z: number) => number | null,
  /** null forbids it, such as to somebody the police hold. */
  climbable: () => Climbable | null = () => null,
): CityWalker {
  const state = blankState();
  let slideVx = 0;
  let slideVz = 0;
  let iceVx = 0;
  let iceVz = 0;
  /** Where the walker was last in the water. */
  let lastWet: { x: number; z: number } | null = null;
  /** Set while the walker is above the street. */
  let above: WalkerHeights | null = null;
  /** Height at which the feet left the ground. */
  let leftAt = 0;
  let fall: Fall | null = null;
  let ladder: Ladder | null = null;
  let steppingOff = 0;
  let ride: Ride | null = null;
  let refusal: ClimbRefusal | null = null;
  /** Where the hands reach in vain, and for how long still. */
  let reaching: { x: number; z: number; left: number } | null = null;
  let rideOnGround = false;

  const groundAt = (x: number, z: number): number => {
    const surfaceY = surfaceYAt?.(x, z);
    if (surfaceY !== null && surfaceY !== undefined) {
      // A wooden footbridge can be absent from the road mesh index, leaving only the bed.
      const level = water.surfaceAt(x, z);
      const deck = level !== null && surfaceY <= level ? collision.deckAt(x, z) : null;
      return Math.max(surfaceY, deck ?? surfaceY) + SOLE_SURFACE_LIFT_M;
    }
    return collision.walkHeight(x, z) + GROUND_LIFT_M;
  };
  /** Water over what is under the feet at height `y`: none for who stands on a bridge. */
  const depthAt = (x: number, z: number, y: number): number => {
    if (iceAt(x, z) !== null) return 0;
    const surface = water.surfaceAt(x, z);
    if (surface === null) return 0;
    const deck = collision.deckAt(x, z);
    const bed = deck !== null && y >= deck - UNDER_DECK_M ? deck : bedAt(x, z, deck !== null);
    return Math.max(0, surface - bed);
  };
  const pushOut = (x: number, z: number) =>
    collision.collideCircle(x, z, WALKER_RADIUS_M, undefined, undefined, undefined, state.y);
  /** What is under the water: the drawn ground, which the bed grid has lowered where it knows. */
  const bedAt = (x: number, z: number, underDeck = false): number => {
    // Under a bridge the highest drawn ground is its deck: ask the bed grid directly.
    const drawn = underDeck ? null : (surfaceYAt?.(x, z) ?? null);
    if (drawn !== null) return drawn;
    const terrain = collision.heightAt(x, z);
    return water.under?.(x, z, terrain) ?? terrain;
  };
  // The surface index returns the highest triangle. A walker below the deck
  // needs the river bed or bank instead, even in ankle-deep water.
  const streetAt = (x: number, z: number, feet: number) => {
    const deck = collision.deckAt(x, z);
    if (deck === null || feet >= deck - UNDER_DECK_M) return groundAt(x, z);
    const drawn = surfaceYAt?.(x, z, deck - UNDER_DECK_M);
    if (drawn != null && drawn < deck - UNDER_DECK_M) return drawn + SOLE_SURFACE_LIFT_M;
    return bedAt(x, z, true) + SOLE_SURFACE_LIFT_M;
  };
  /** Where a swimmer's feet are at (x, z). */
  const floatAt = (x: number, z: number): number =>
    floatY(water.surfaceAt(x, z)!, bedAt(x, z, collision.deckAt(x, z) !== null));

  /** On the street or on the roof at height `y`. */
  const standsAt = (x: number, y: number, z: number): boolean =>
    y <= Math.max(streetAt(x, z, y), above?.floorAt(x, z, y + ROOF_STEP_M) ?? -Infinity) + 0.05;

  let plan: Plan | null = null;
  const surroundings = () => ({
    city: collision,
    roof: above,
    floor: groundAt,
    allowDrop: true,
    wet: (x: number, z: number) => depthAt(x, z, groundAt(x, z)) > 0.08,
  });
  /** `onBar` hears why nothing here can be climbed. */
  const climbFrom = (
    onBar?: (bar: ClimbRefusal | null) => void,
  ): { plan: ClimbPlan; heights: WalkerHeights } | null => {
    if (plan || ladder || ride || !state.grounded || state.swimming || state.windup) return null;
    if (depthAt(state.x, state.z, state.y) > 0) return null;
    const world = climbable();
    if (!world) return null;
    const { yaw } = state;
    const [dx, dz] = [-Math.sin(yaw), -Math.cos(yaw)];
    const ahead = [
      surroundings(),
      world.roofs,
      state,
      bodyScale(),
      WALKER_RADIUS_M,
      dx,
      dz,
    ] as const;
    const next = climbOver(...ahead);
    if (!next) onBar?.(climbRefusal(...ahead));
    return next && { plan: next, heights: world.heights() };
  };
  // Keep the normal climb physics and cancel only the queued seat on movement.
  let sitOnLanding = false;
  const settle = () => sit(surroundings(), state, bodyScale(), WALKER_RADIUS_M);
  const finishPlan = () => {
    plan = sitOnLanding && above && state.grounded ? settle() : null;
    sitOnLanding = false;
  };
  const resetPlan = () => {
    sitOnLanding = false;
    if (reaching) state.climb = null;
    reaching = refusal = null;
    plan?.cancel(true);
    plan = null;
  };
  const placeWalker = (x: number, z: number, yaw: number, from = Infinity): void => {
    resetPlan();
    state.x = x;
    state.z = z;
    state.swimming = swims(false, depthAt(x, z, from));
    state.y = state.swimming ? floatAt(x, z) : streetAt(x, z, from);
    state.yaw = yaw;
    state.pitch = 0;
    state.vy = 0;
    state.windup = 0;
    state.grounded = true;
    state.buttons = 0;
    slideVx = 0;
    slideVz = 0;
    iceVx = 0;
    iceVz = 0;
    lastWet = null;
    above = null;
    ladder = null;
    steppingOff = 0;
    ride = null;
    leftAt = state.y;
    fall = null;
  };

  /** Stands the walker on something above the street. */
  const standOn = (x: number, y: number, z: number, yaw: number, heights: WalkerHeights): void => {
    placeWalker(x, z, yaw);
    above = heights;
    state.swimming = false;
    state.y = y + SOLE_SURFACE_LIFT_M;
    leftAt = state.y;
  };

  const letGo = (): void => {
    if (!ladder || !above) return;
    const at = dropOf(ladder);
    standOn(at.x, state.y - SOLE_SURFACE_LIFT_M, at.z, state.yaw, above);
  };

  /** One tick on the ladder: forward is up, back is down, jump lets go. */
  const climbStep = (input: PlayerInput, dt: number): void => {
    const held = ladder!;
    if ((input.buttons & BUTTON.JUMP) !== 0 && (state.buttons & BUTTON.JUMP) === 0) {
      letGo();
      return;
    }
    const way = Math.max(-1, Math.min(1, input.forward));
    const foot = footOf(held);
    const bottom = groundAt(foot.x, foot.z);
    state.y = Math.min(climbLimit(held), state.y + way * CLIMB_SPEED_MPS * dt);
    state.yaw = climbYaw(held);
    if (way < 0 && state.y <= bottom) {
      const ground = dropOf(held);
      placeWalker(ground.x, ground.z, state.yaw);
    } else if (way > 0 && state.y >= climbLimit(held)) {
      const deck = deckOf(held);
      standOn(deck.x, held.top, deck.z, state.yaw, above!);
      steppingOff = STEP_OFF_S;
    }
  };

  return {
    groundAt: (x, z, from) => (from === undefined ? groundAt(x, z) : streetAt(x, z, from)),
    get: () => ({ ...state }),
    sit() {
      if (plan || ladder || ride || !state.grounded || state.swimming || state.windup) return false;
      plan = settle();
      if (!plan && !above && !depthAt(state.x, state.z, state.y)) {
        const way = climbFrom();
        if (way?.plan.way === 'up') {
          plan = way.plan;
          above = way.heights;
          leftAt = state.y;
          sitOnLanding = true;
          return true;
        }
        if (!climbable()) return false;
        const { yaw } = state;
        const up = mantle(
          surroundings(),
          state,
          bodyScale(),
          WALKER_RADIUS_M,
          -Math.sin(yaw),
          -Math.cos(yaw),
          top => {
            above = top;
          },
        );
        if (up) {
          plan = up;
          leftAt = state.y;
          sitOnLanding = true;
        }
      }
      return !!plan;
    },
    sitting: () => sitOnLanding || plan?.kind === 'sit',
    climbAhead: () => climbFrom()?.plan.way ?? null,
    clambering: () => plan?.kind === 'climb',
    takeRefusal() {
      const told = refusal;
      refusal = null;
      return told;
    },
    seatYaw: () => plan?.facing ?? state.yaw,
    stand(immediate) {
      sitOnLanding = false;
      if (plan?.kind === 'sit') {
        plan.cancel(immediate);
        if (immediate) plan = null;
      }
    },
    place: placeWalker,
    placeAloft: standOn,
    climb(held, from, heights) {
      const foot = footOf(held);
      placeWalker(foot.x, foot.z, climbYaw(held));
      above = heights;
      ladder = held;
      state.swimming = false;
      if (from === 'top') state.y = held.top;
      leftAt = state.y;
    },
    mount(next, onGround = false) {
      resetPlan();
      ride = next;
      rideOnGround = onGround;
    },
    riding: () => ride !== null,
    climbing: () => ladder !== null,
    letGo,
    aloft: () => above !== null || (ride !== null && !rideOnGround),
    takeFall() {
      const landed = fall;
      fall = null;
      return landed;
    },
    teleport(x, y, z, yaw) {
      placeWalker(x, z, yaw, Number.isFinite(y) ? y : Infinity);
      if (Number.isFinite(y)) {
        const ground = streetAt(x, z, y);
        if (y > ground + SNAP_GROUND_M) {
          state.y = y;
          leftAt = y;
          state.grounded = false;
        }
      }
    },
    step(input, dt) {
      const step = Math.min(Math.max(dt, 0), 0.05);
      if (ride) {
        Object.assign(state, ride(input, step));
        state.buttons = input.buttons;
        state.lastSeq = input.seq;
        return { ...state };
      }
      if (ladder) {
        climbStep(input, step);
        state.buttons = input.buttons;
        state.lastSeq = input.seq;
        return { ...state };
      }
      let forward = Math.max(-1, Math.min(1, input.forward));
      let strafe = Math.max(-1, Math.min(1, input.strafe));
      if (steppingOff > 0) {
        steppingOff = forward > 0 && !strafe ? Math.max(0, steppingOff - step) : 0;
        if (steppingOff > 0) forward = 0;
      }
      const len = Math.hypot(forward, strafe);
      if (len > 1) {
        forward /= len;
        strafe /= len;
      }
      const sprint = (input.buttons & BUTTON.SPRINT) !== 0;
      const swimming = state.swimming === true;
      const depth = depthAt(state.x, state.z, state.y);
      const speed = swimming
        ? sprint
          ? SWIM_SPRINT_MPS
          : SWIM_SPEED_MPS
        : (sprint ? RUN_SPEED_MPS : WALK_SPEED_MPS) * (depth > 0 ? WADE_SPEED_FACTOR : 1);
      if (depth > 0) lastWet = { x: state.x, z: state.z };
      const byWater =
        lastWet !== null && Math.hypot(state.x - lastWet.x, state.z - lastWet.z) < BANK_REACH_M;
      const sin = Math.sin(input.yaw);
      const cos = Math.cos(input.yaw);
      let dx = (-sin * forward + cos * strafe) * speed * step;
      let dz = (-cos * forward - sin * strafe) * speed * step;

      // Slopes: cancel the uphill part of a step that is too steep to climb, and let steeper
      // bank slopes slide the walker downhill while grounded.
      const gradient = walkGradient(collision, state.x, state.z, state.y);
      if (!above && !byWater && state.grounded && gradient.slope > 1e-4) {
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

      // On ice and packed snow the feet take up and lose speed slowly.
      const grip = state.grounded && !swimming && !above ? footGrip(state.x, state.z) : null;
      if (grip === null) [iceVx, iceVz] = [dx / step, dz / step];
      else {
        const blend = 1 - Math.exp(-grip * step);
        iceVx += (dx / step - iceVx) * blend;
        iceVz += (dz / step - iceVz) * blend;
        dx = iceVx * step;
        dz = iceVz * step;
      }

      const jumpEdge = (input.buttons & BUTTON.JUMP) !== 0 && (state.buttons & BUTTON.JUMP) === 0;
      if (
        !plan &&
        jumpEdge &&
        state.grounded &&
        !above &&
        !swimming &&
        !depth &&
        len > STANDING_INPUT &&
        step > 0
      ) {
        plan = jump(surroundings(), state, bodyScale(), WALKER_RADIUS_M, dx / step, dz / step);
        plan ??= mantle(surroundings(), state, bodyScale(), WALKER_RADIUS_M, dx, dz, top => {
          above = top;
        });
        if (plan) {
          leftAt = state.y;
          state.windup = 0;
        }
      }
      // Somebody who runs over a roof leaps off its edge; anybody else climbs down.
      if (!plan && jumpEdge && step > 0 && !(above && sprint && len > STANDING_INPUT)) {
        const way = climbFrom(bar => {
          refusal = bar;
          if (bar) reaching = { x: bar.x, z: bar.z, left: REACH_UP_S };
        });
        if (way) {
          plan = way.plan;
          leftAt = state.y;
          if (way.plan.way !== 'over') above = way.heights;
        }
      }
      if (len || input.buttons) sitOnLanding = false;
      if (plan?.kind === 'climb') {
        const { y } = state;
        const moving = plan.step(step);
        state.grounded = moving
          ? (plan as ClimbPlan).walking()
          : standsAt(state.x, state.y, state.z);
        state.vy = state.grounded || step === 0 ? 0 : (state.y - y) / step;
        if (!moving) {
          if (state.grounded && above && above.floorAt(state.x, state.z, state.y) === null)
            above = null;
          leftAt = state.y;
          finishPlan();
        }
        state.pitch = input.pitch ?? 0;
        state.buttons = input.buttons;
        state.lastSeq = input.seq;
        return { ...state };
      }
      if (plan) {
        const flight = plan.kind !== 'sit';
        if (!flight && (len || input.buttons)) plan.cancel();
        const oldY = state.y;
        const moving = plan.step(step);
        if (flight) {
          if (plan.kind === 'jump') state.yaw = input.yaw;
          if (!moving && plan.kind === 'mantle' && above) {
            state.grounded = true;
            state.y += SOLE_SURFACE_LIFT_M;
            state.vy = 0;
            leftAt = state.y;
          } else {
            state.grounded = !moving && state.y <= groundAt(state.x, state.z) + 0.03;
            if (state.grounded) {
              state.vy = 0;
              fall = { drop: leftAt - state.y, wet: false };
            } else if (moving && step > 0) state.vy = (state.y - oldY) / step;
          }
        }
        if (!moving) finishPlan();
        state.pitch = input.pitch ?? 0;
        state.buttons = input.buttons;
        state.lastSeq = input.seq;
        return { ...state };
      }
      if (reaching) {
        // The body jumps as usual, the arms go up the wall.
        reaching.left -= step;
        const share = Math.sin(Math.PI * Math.max(0, reaching.left / REACH_UP_S));
        const y = state.y + REACH_UP_M * bodyScale();
        state.climb =
          reaching.left > 0 ? { x: reaching.x, y, z: reaching.z, grip: share, rise: 0 } : null;
        if (!state.climb) reaching = null;
      }
      let nx = state.x + dx;
      let nz = state.z + dz;
      if (above?.blocks?.(nx, nz, state.y + ROOF_STEP_M)) [nx, nz] = [state.x, state.z];
      // During car loading the temporary walker already stands on the survey tile.
      // At its unloaded edge wait in place instead of snapping back to Okhtyrka.
      const bounds = collision.bounds();
      const limitX = Math.min(Math.max(nx, bounds.minX + 1), bounds.maxX - 1);
      const limitZ = Math.min(Math.max(nz, bounds.minZ + 1), bounds.maxZ - 1);
      if ((nx !== limitX || nz !== limitZ) && surveyHeight?.(nx, nz) == null) {
        if (surveyHeight?.(state.x, state.z) != null) {
          nx = state.x;
          nz = state.z;
        } else {
          nx = limitX;
          nz = limitZ;
        }
      }
      let resolved: { x: number; z: number };
      if (!above) resolved = pushOut(nx, nz);
      else {
        resolved = above.push(nx, nz, WALKER_RADIUS_M, state.y);
      }
      // Near the street walls and cars stop whoever has nothing under the feet.
      const low =
        !above ||
        (state.y - groundAt(resolved.x, resolved.z) < STREET_REACH_M &&
          above.floorAt(resolved.x, resolved.z, state.y + ROOF_STEP_M) === null);
      if (above && low) resolved = pushOut(resolved.x, resolved.z);
      if (low) {
        resolved = collision.collideVehicles(resolved.x, state.y, resolved.z, WALKER_RADIUS_M);
      }
      state.x = resolved.x;
      state.z = resolved.z;
      // Jumping from below a low span cannot turn its underside into a floor.
      const supportY = state.grounded ? state.y : Math.min(state.y, leftAt);
      const street = streetAt(state.x, state.z, supportY);
      const roof = above?.floorAt(state.x, state.z, state.y + ROOF_STEP_M) ?? null;
      const solid =
        roof !== null && roof + SOLE_SURFACE_LIFT_M > street ? roof + SOLE_SURFACE_LIFT_M : street;
      const deep = roof === null && swims(swimming, depthAt(state.x, state.z, supportY));
      const ground = deep ? floatAt(state.x, state.z) : solid;
      const wasGrounded = state.grounded;
      const stoodAt = state.y;

      if (!state.grounded || swimming) state.windup = 0;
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

      state.swimming = deep && state.grounded;

      if (wasGrounded && !state.grounded) {
        leftAt = stoodAt;
      } else if (!wasGrounded && state.grounded) {
        const level =
          depthAt(state.x, state.z, state.y) > 0 ? water.surfaceAt(state.x, state.z) : null;
        fall = { drop: leftAt - (level ?? state.y), wet: level !== null };
      }
      // Down on the street or in the river again: the ordinary rules take over.
      if (state.grounded && (deep || ground === street)) above = null;

      state.yaw = input.yaw;
      state.pitch = input.pitch ?? 0;
      state.buttons = input.buttons;
      state.lastSeq = input.seq;
      return { ...state };
    },
  };
}

function fenceBetween(collision: CityCollision, from: CarFootprint, x: number, z: number) {
  const steps = Math.ceil(Math.hypot(x - from.x, z - from.z) / 0.25);
  for (let i = 1; i < steps; i++) {
    const share = i / steps;
    if (collision.fenced(from.x + (x - from.x) * share, from.z + (z - from.z) * share, 0.1))
      return true;
  }
  return false;
}

/**
 * Finds walkable ground next to the driver door first, then the rest of the car perimeter.
 * Rejects spots inside buildings or other cars, in the river and on steep banks, unless the car
 * itself is in water deep enough to swim in; returns null when nothing within reach is safe.
 */
export function findExitPlacement(
  collision: CityCollision,
  water: WaterField | null,
  car: CarFootprint,
  maxDistance = 5,
  accept?: (x: number, z: number) => boolean,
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
  if (car.preferredExit) candidates.push({ lx: car.preferredExit.x, lz: car.preferredExit.z });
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
  const exitBedAt = (x: number, z: number): number => {
    const deck = collision.deckAt(x, z);
    if (deck !== null && (car.y === undefined || car.y >= deck - UNDER_DECK_M))
      return collision.walkHeight(x, z);
    const terrain = collision.heightAt(x, z);
    return water?.under?.(x, z, terrain) ?? terrain;
  };
  const level = water?.surfaceAt(car.x, car.z) ?? null;
  const afloat = !accept && level !== null && swims(false, level - exitBedAt(car.x, car.z));
  for (const local of candidates) {
    const { x, z } = toWorld(local.lx, local.lz);
    if (x < bounds.minX + 2 || x > bounds.maxX - 2 || z < bounds.minZ + 2 || z > bounds.maxZ - 2)
      continue;
    if (boxDistance(carBox, x, z) < radius) continue;
    const gradient = walkGradient(collision, x, z, collision.walkHeight(x, z));
    if (!afloat && gradient.slope > MAX_EXIT_SLOPE_TAN) continue;
    // Out of a car in deep water one swims: the bed and the water round it are no matter.
    if (water && !afloat) {
      const surface = water.surfaceAt(x, z);
      if (surface !== null && surface - exitBedAt(x, z) > EXIT_MAX_WATER_DEPTH_M) continue;
    }
    if (!collision.isClear(x, z, radius) || (accept && !accept(x, z))) continue;
    // Not on the far side of a fence.
    if (fenceBetween(collision, car, x, z)) continue;
    return { x, z, yaw: car.yaw };
  }
  return null;
}
