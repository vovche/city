// Free-drive experiment for the Okhtyrka OSM world: a normal-size arcade car with a chase camera.
// It is deliberately independent of the walk/race simulation: the city package has no nav graph
// or vehicle colliders, so the car samples the DEM height grid and pushes out of building and
// parked-car OBBs through the shared city collision index (city-collision.ts).
import { iceAt } from '../season/ice';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import type { Scene } from '@babylonjs/core/scene';
import { createDriveHud, type DriveHudOptions } from './drive-hud';
import {
  createCityCollision,
  createNearProbe,
  type CityCollision,
  type NearProbe,
} from './city-collision';
import { mountHud, unmountHud } from '../ui/hud-regions';
import { SURFACE_CLEARANCE_M } from './car-ground';
import type { SurfaceHeightSource } from './surface-index';
import { createCameraShake } from '../camera/shake';
import { createChaseCamera } from './chase-camera';
import { createArmCollision, type DynamicObstacles } from './drive-arms';
import {
  createVehicleState,
  hitWall,
  scaleVelocity,
  slipAngle,
  stepVehicle,
  stopVehicle,
  travelSpeed,
  worldVelocity,
  MAX_ACCEL_MPS2,
  NITRO_ACCEL_MPS2,
  type VehicleInput,
} from './vehicle-dynamics';
import type { VehicleContacts } from './vehicle-contacts';
import type { StuckIn } from './bog';
import { createHop, HOP_MIN_MPS, type Hop } from './stunts/hop';
import { FLOAT_MAX_MPS, rideHeight } from './water-rules';
import type { Handling } from './handling';
import type { RealCar } from './realistic';
import { createRoughRide } from './rough-ride';
import { createStuckHud } from './stuck-hud';
import { nearestRoadSpot } from './tow';

export { createNearProbe, type NearProbe };
export type { ArmVisitor, DynamicObstacles } from './drive-arms';

export interface DriveSurface {
  spawn: { x: number; z: number; yaw: number };
  terrain: { x0: number; z0: number; cell: number; n: number; heights: number[][] };
  /** [x0,z0,x1,z1,x2,z2,x3,z3,base,top] corners of the minimum rotated rectangle */
  buildings: number[][];
  /** [buildingIndex, x0,z0,x1,z1,x2,z2,x3,z3] tight convex parts; absent in older packages. */
  buildingParts?: number[][];
  /** [cx, cz, tx, tz, length, width] parked cars, tx/tz along the body; absent in older packages. */
  cars?: number[][];
  /** City centrelines and their optional parallel B1 way identifiers. */
  roads?: [string, number[][]][];
  roadIds?: (string | null)[];
  /** [street name, [[x,z], …]] for the HUD street label; absent in older packages. */
  streets?: [string, number[][]][];
  /** [cx, cz, halfLength, halfWidth, angle] of speed bumps; absent in older packages. */
  bumps?: number[][];
  /** [halfWidth, x,z,height, …] bridge decks/ramps; absent in older packages. */
  bridges?: number[][];
  /** Runs of bridge railing, [x,y,z, x,y,z, …] on the pavement edge; absent in older packages. */
  railings?: number[][];
  /** DEM grid of the outer 15.6 km region, used outside the detailed city terrain. */
  regionTerrain?: { x0: number; z0: number; cell: number; n: number; heights: number[][] };
  /** Low-detail outer-region building OBBs, same row shape as `buildings`. */
  regionBuildings?: number[][];
  /** Low-detail outer-region road centrelines, same row shape as `roads`. */
  regionRoads?: [string, number[][]][];
  /** Named outer streets for the HUD street label. */
  regionStreets?: [string, number[][]][];
  /** Bounds of the minimap image covering the whole 15.6 km region. */
  map?: { x0: number; z0: number; size: number; px: number };
}

export interface DriveMotion {
  /** Travel speed whatever way the nose points, m/s. */
  travel: number;
  /** Angle from the nose to the travel, rad; + = travels to the right of the nose. */
  slipAngle: number;
  /** 0 = the tyres hold, 1 = full drift. */
  slide: number;
  /** Front wheels, −1…1, + = right. */
  steer: number;
}

/** What happened to the car since the last call, for the arcade stunts. */
export interface ArcadeReport {
  airborne: boolean;
  landedS: number;
  crashed: boolean;
}

export interface DriveMode {
  /** The arcade option: jumps happen only with it. */
  setArcade(on: boolean): void;
  arcade(): ArcadeReport;
  /** Installs (or removes with null) the lowered-arm provider; may happen after the drive began. */
  setObstacles(obstacles: DynamicObstacles | null): void;
  /** Moves the car; throttle/steer are −1…1, boost is Shift, handbrake (drift) is Space. */
  update(
    dt: number,
    throttle: number,
    steer: number,
    boost: boolean,
    handbrake?: boolean,
    nitro?: boolean,
  ): void;
  /** Chase camera; call instead of the walking camera while active. */
  applyCamera(camera: TargetCamera, dt: number): void;
  /** Tractors and the like cope with soft ground. */
  setOffroad(offroad: boolean): void;
  /** Pull, top speed, turning and size of the boarded model. */
  setHandling(handling: Handling): void;
  /** Realistic figures of the boarded car; null = the arcade physics. */
  setReal(real: RealCar | null): void;
  /** Current pose for parking the car on exit. */
  pose(): { x: number; y: number; z: number; yaw: number; speed: number };
  /** Tyres of the running car for its visuals; the object is reused. */
  motion(): DriveMotion;
  /** Parked-car and speed-bump colliders count only where the probe says the tile is near; null = everywhere. */
  setNearProbe(probe: NearProbe | null): void;
  /** A car that floats rides on this water (null = dry); null for every other car. */
  setFloat(water: ((x: number, z: number) => number | null) | null): void;
  /** Puts the car on the ground at an arbitrary point (boarded car pose). */
  place(x: number, z: number, yaw: number): void;
  /** Shakes the chase camera after a knock: trauma 0…1, upward kick in radians. */
  jolt(trauma: number, kickRad: number): void;
  setActive(active: boolean): void;
  dispose(): void;
}

const CAR_RADIUS = 1.35;
/** The collision sweep resolves ~0.7 m of travel; faster frames are split into substeps. */
const MAX_STEP_M = 0.7;
/** Longest physics step, s: the car drives the same at 30 and at 144 frames per second. */
const MAX_STEP_S = 1 / 120;
/** Longest frame simulated in real time, s; the frame loop clamps its frames the same way. */
const MAX_FRAME_S = 0.1;
/** Speed a speed bump lets through, m/s. */
const BUMP_SPEED_MPS = 6;
/** Share of the speed left after a lowered arm stopped the car; below the limit it just stops. */
const ARM_KEEP = 0.1;
const ARM_STOP_MPS = 0.5;
/** Speed kept over a bump taken as a jump. */
const HOP_KEEP = 0.9;
/** A contact that changes the speed by less is a brush, not a crash, m/s. */
const CRASH_MPS = 1;
/** Share of the speed the car keeps when it goes through a bridge railing. */
const RAIL_KEEP = 0.7;
/** A drop deeper than this through a broken railing is a fall, m. */
const FALL_FROM_M = 0.3;
const FALL_MPS2 = 9.8;
/** Shift adds pull only to the arcade car. */
const HINT = {
  arcade: 'W/S — газ і гальма · A/D — кермо · Пробіл — дрифт · Shift — прискорення · G — вийти',
  real: 'W/S — газ і гальма · A/D — кермо · Пробіл — дрифт · G — вийти',
};
/** The body follows the road height at this rate, 1/s. */
const HEIGHT_FOLLOW_PER_S = 14;
/** The asphalt sits a few centimetres above the DEM; keep the wheels on the road surface. */
const ROAD_LIFT = 0.2;

export async function loadDriveSurface(url: string): Promise<DriveSurface> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`drive.json: HTTP ${response.status}`);
  return parseDriveSurface(await response.json());
}

export function parseDriveSurface(raw: unknown): DriveSurface {
  const value = raw as Partial<DriveSurface>;
  const t = value.terrain;
  if (!t || !Array.isArray(t.heights) || t.heights.length !== t.n + 1) {
    throw new Error('drive.json: terrain grid is missing or malformed');
  }
  if (!value.spawn || !Array.isArray(value.buildings)) {
    throw new Error('drive.json: spawn or buildings are missing');
  }
  const region = value.regionTerrain;
  if (
    region !== undefined &&
    (!region ||
      !Array.isArray(region.heights) ||
      region.heights.length !== region.n + 1 ||
      !region.heights.every(row => Array.isArray(row) && row.length === region.n + 1))
  ) {
    throw new Error('drive.json: regionTerrain grid is malformed');
  }
  return value as DriveSurface;
}

interface DriveOptions {
  hud?: boolean;
  /** Rejects a resolved substep before its position and heading are committed. */
  canMove?: (x: number, z: number, yaw: number) => boolean;
  /** Cars and street furniture that give way when they are hit; without it cars are walls. */
  contacts?: VehicleContacts;
  /** The car has got stuck there, or is towed away from there. */
  onStuck?: (what: StuckIn | 'tow', x: number, z: number) => void;
}

export function createDriveMode(
  scene: Scene,
  surface: DriveSurface,
  sharedCollision?: CityCollision,
  hudOptions?: DriveHudOptions,
  groundSurface: SurfaceHeightSource | null = null,
  { hud: showHud = true, canMove, contacts, onStuck }: DriveOptions = {},
): DriveMode {
  const collision = sharedCollision ?? createCityCollision(surface);
  const heightAt = (x: number, z: number): number => collision.heightAt(x, z);
  /** Rendered road/track surface under the car, falling back to DEM + ROAD_LIFT. */
  const supportAt = (x: number, z: number): number => {
    const rendered = groundSurface?.heightAt(x, z) ?? null;
    return rendered !== null
      ? rendered + SURFACE_CLEARANCE_M
      : Math.max(heightAt(x, z) + ROAD_LIFT, iceAt(x, z) ?? -Infinity);
  };
  let nearProbe: NearProbe | null = null;
  const arm = createArmCollision();

  const bridges = (surface.bridges ?? []).map(row => {
    const halfWidth = row[0] as number;
    // Older packages nested the profile as row[1]; accept both shapes.
    const nested = row[1] as unknown;
    const flat = Array.isArray(nested) ? (nested as number[]) : row;
    const start = Array.isArray(nested) ? 0 : 1;
    const points: { x: number; z: number; h: number }[] = [];
    for (let i = start; i + 2 < flat.length; i += 3) {
      points.push({ x: flat[i]!, z: flat[i + 1]!, h: flat[i + 2]! });
    }
    return { halfWidth, points };
  });
  /** Height of a bridge deck/ramp under the car, or null when it is on open ground. */
  const bridgeHeightAt = (x: number, z: number): number | null => {
    let best: number | null = null;
    for (const bridge of bridges) {
      for (let i = 1; i < bridge.points.length; i++) {
        const a = bridge.points[i - 1]!;
        const b = bridge.points[i]!;
        const ex = b.x - a.x;
        const ez = b.z - a.z;
        const lengthSq = ex * ex + ez * ez;
        if (lengthSq < 1e-6) continue;
        const t = Math.min(Math.max(((x - a.x) * ex + (z - a.z) * ez) / lengthSq, 0), 1);
        const px = a.x + ex * t;
        const pz = a.z + ez * t;
        const distance = Math.hypot(x - px, z - pz);
        if (distance > bridge.halfWidth + 0.6) continue;
        const h = a.h + (b.h - a.h) * t;
        if (best === null || h > best) best = h;
      }
    }
    return best;
  };

  const bumps = (surface.bumps ?? []).map(row => {
    const [cx, cz, halfLength, halfWidth, angle] = row as [number, number, number, number, number];
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    return { cx, cz, ux, uz, vx: -uz, vz: ux, hu: halfLength, hv: halfWidth };
  });

  let x = surface.spawn.x;
  let z = surface.spawn.z;
  const car = createVehicleState(surface.spawn.yaw);
  const input: VehicleInput = { throttle: 0, steer: 0, boost: false, handbrake: false };
  const velocity = { x: 0, z: 0 };
  const motion: DriveMotion = { travel: 0, slipAngle: 0, slide: 0, steer: 0 };
  const inHouse = (x: number, z: number, radius: number): boolean =>
    collision.collideCircle(x, z, radius, undefined, true).hit;
  const chase = createChaseCamera(heightAt, inHouse);
  const shake = createCameraShake();
  const at = { x: 0, z: 0 };
  let y = supportAt(x, z);
  let active = false;
  let hop: Hop | null = null;
  let onBump = false;
  let crashed = false;
  let floatOn: ((x: number, z: number) => number | null) | null = null;
  /** Downward speed after leaving a bridge through its railing, m/s. */
  let fallMps = 0;
  let radius = CAR_RADIUS;

  const hud = showHud ? createDriveHud(surface, hudOptions) : null;
  const hint = showHud ? document.createElement('div') : null;
  if (hint) {
    hint.id = 'bell-drive-hint';
    hint.className = 'bell-chip';
    hint.textContent = HINT.arcade;
    hint.style.display = 'none';
    mountHud(hint, 'bottom');
  }

  const ride = createRoughRide((px, pz) => groundSurface?.kindAt?.(px, pz) ?? 'asphalt');
  const roads = [...(surface.roads ?? []), ...(surface.regionRoads ?? [])];
  const stuckHud = showHud
    ? createStuckHud(
        () => tow(),
        () => active,
      )
    : null;
  /** Sets a stuck car down on the nearest street. */
  const tow = (): void => {
    const spot = ride.stuck ? nearestRoadSpot(roads, x, z) : null;
    if (!spot) return;
    onStuck?.('tow', x, z);
    mode.place(spot.x, spot.z, spot.yaw);
  };

  const crossesBump = (): boolean => {
    for (const bump of bumps) {
      if (nearProbe && !nearProbe(bump.cx, bump.cz)) continue;
      const dx = x - bump.cx;
      const dz = z - bump.cz;
      const along = dx * bump.ux + dz * bump.uz;
      const across = dx * bump.vx + dz * bump.vz;
      if (Math.abs(along) <= bump.hu + 0.45 && Math.abs(across) <= bump.hv + 0.2) return true;
    }
    return false;
  };

  /** One substep with every collision; false when `canMove` refused it. */
  const move = (dt: number): boolean => {
    const yaw = car.yaw;
    const { throttle, boost, handbrake, nitro } = input;
    const paved = !!hop?.airborne || bridgeHeightAt(x, z) !== null;
    const event = ride.step(x, z, car, input, paved, dt);
    if (event === 'stuck' && ride.stuck) onStuck?.(ride.stuck, x, z);
    if (event === 'jolt' || event === 'stuck') shake.addTrauma(0.35);
    if (event === 'swing' || event === 'freed') shake.addTrauma(0.2);
    stepVehicle(car, input, dt);
    Object.assign(input, { throttle, boost, handbrake }, nitro === undefined ? {} : { nitro });
    worldVelocity(car, velocity);
    const toX = x + velocity.x * dt;
    const toZ = z + velocity.z * dt;
    if (contacts) {
      const broken = collision.breakRails(toX, toZ, radius, velocity.x, velocity.z);
      if (broken.length) {
        contacts.rails(broken, velocity.x, velocity.z);
        scaleVelocity(car, RAIL_KEEP);
        crashed = true;
      }
    }
    const pushed = collision.collideCar(toX, toZ, radius, !!contacts);
    if (pushed.hit) {
      const depth = Math.hypot(pushed.x - toX, pushed.z - toZ);
      if (depth > 1e-9) {
        const nx = (pushed.x - toX) / depth;
        const nz = (pushed.z - toZ) / depth;
        const into = -(velocity.x * nx + velocity.z * nz);
        contacts?.wall(pushed.x - nx * radius, pushed.z - nz * radius, nx, nz, into);
        hitWall(car, nx, nz, dt);
        if (into > CRASH_MPS) crashed = true;
      }
    }
    at.x = pushed.x;
    at.z = pushed.z;
    const speedBefore = car.speed;
    const slipBefore = car.slip;
    contacts?.resolve(at, car, dt);
    if (Math.hypot(car.speed - speedBefore, car.slip - slipBefore) > CRASH_MPS) crashed = true;
    const arms = arm.collide(x, z, at.x, at.z);
    // Only the part of the speed that pushes into the arm is lost; reversing stays free.
    if (arms.stopped) crashed = true;
    if (arms.stopped) scaleVelocity(car, travelSpeed(car) < ARM_STOP_MPS ? 0 : ARM_KEEP);
    if (canMove && !canMove(arms.x, arms.z, car.yaw)) {
      stopVehicle(car);
      car.yaw = yaw;
      return false;
    }
    x = arms.x;
    z = arms.z;
    const travel = travelSpeed(car);
    const bumping = travel > BUMP_SPEED_MPS && crossesBump();
    // In the arcade mode a fast car flies over the bump instead of crawling over it.
    if (hop && bumping && !onBump && travel > HOP_MIN_MPS) {
      hop.bump(travel);
      scaleVelocity(car, HOP_KEEP);
      onBump = true;
    }
    if (!bumping && !hop?.airborne) onBump = false;
    if (bumping && !onBump) scaleVelocity(car, BUMP_SPEED_MPS / travel);
    return true;
  };

  const mode: DriveMode = {
    setOffroad: ride.setOffroad,
    setHandling(handling) {
      input.handling = handling;
      radius = handling.radius;
    },
    setReal(real) {
      if (real) input.real = real;
      else delete input.real;
      if (hint) hint.textContent = real ? HINT.real : HINT.arcade;
    },
    setArcade(on) {
      if (on === (hop !== null)) return;
      hop = on ? createHop() : null;
      onBump = crashed = false;
      if (!on) delete input.nitro;
    },
    arcade() {
      const report = {
        airborne: hop?.airborne ?? false,
        landedS: hop?.takeLanding() ?? 0,
        crashed,
      };
      crashed = false;
      return report;
    },
    update(dt, throttle, steer, boost, handbrake = false, nitro) {
      if (!active) return;
      const step = Math.min(dt, MAX_FRAME_S);
      if (!(step > 0)) return;
      input.throttle = throttle;
      input.steer = steer;
      input.boost = boost;
      input.handbrake = handbrake;
      if (nitro === undefined) delete input.nitro;
      else input.nitro = nitro;
      const pull = nitro ? NITRO_ACCEL_MPS2 : MAX_ACCEL_MPS2;
      const fastest = travelSpeed(car) + pull * step;
      const substeps = Math.ceil(Math.max(step / MAX_STEP_S, (fastest * step) / MAX_STEP_M));
      contacts?.begin(x, z, fastest * step);
      for (let i = 0; i < substeps; i++) if (!move(step / substeps)) break;
      contacts?.end();
      const beyond = collision.beyondBrokenRail(x, z);
      const deck = beyond ? null : bridgeHeightAt(x, z);
      let targetY = deck ?? supportAt(x, z);
      if (floatOn) {
        const ride = rideHeight(targetY, floatOn(x, z));
        const travel = travelSpeed(car);
        if (ride > targetY && Math.abs(travel) > FLOAT_MAX_MPS)
          scaleVelocity(car, FLOAT_MAX_MPS / Math.abs(travel));
        targetY = ride;
      }
      const rolling = y + (targetY - y) * (1 - Math.exp(-HEIGHT_FOLLOW_PER_S * step));
      if (fallMps > 0 || (beyond && y - targetY > FALL_FROM_M)) {
        fallMps += FALL_MPS2 * step;
        y = Math.max(targetY, y - fallMps * step);
        if (y <= targetY) fallMps = 0;
      } else y = hop ? hop.step(step, targetY, y, rolling, travelSpeed(car)) : rolling;
      hud?.update(x, z, car.yaw);
      stuckHud?.show(ride.stuck);
    },
    applyCamera(camera, dt) {
      chase.apply(camera, dt, x, y, z, car.yaw, slipAngle(car) * car.slide);
      const nudge = shake.step(dt);
      camera.rotation.x -= nudge.pitch;
      camera.rotation.y += nudge.yaw;
      camera.rotation.z += nudge.roll;
    },
    jolt(trauma, kickRad) {
      shake.addTrauma(trauma);
      shake.kick(kickRad);
    },
    setObstacles: arm.setObstacles,
    setNearProbe(probe) {
      nearProbe = probe;
      collision.setNearProbe(probe);
    },
    pose: () => ({ x, y, z, yaw: car.yaw, speed: car.speed }),
    motion() {
      motion.travel = travelSpeed(car);
      motion.slipAngle = slipAngle(car);
      motion.slide = car.slide;
      motion.steer = car.steer;
      return motion;
    },
    setFloat(water) {
      floatOn = water;
    },
    place(nextX, nextZ, nextYaw) {
      x = nextX;
      z = nextZ;
      stopVehicle(car);
      fallMps = 0;
      ride.reset();
      stuckHud?.show(null);
      car.yaw = nextYaw;
      arm.reset();
      hop?.reset();
      onBump = false;
      // A move by hand ends whatever trick was running.
      crashed = true;
      y = floatOn ? rideHeight(supportAt(x, z), floatOn(x, z)) : supportAt(x, z);
      chase.reset();
    },
    setActive(next) {
      active = next;
      if (!next) stopVehicle(car);
      if (!next) stuckHud?.show(null);
      if (hint) hint.style.display = next ? '' : 'none';
      hud?.setActive(next);
      if (next) chase.reset();
    },
    dispose() {
      hud?.dispose();
      stuckHud?.dispose();
      if (hint) unmountHud(hint);
    },
  };
  return mode;
}
