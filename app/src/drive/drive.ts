// Free-drive experiment for the Okhtyrka OSM world: a normal-size arcade car with a chase camera.
// It is deliberately independent of the walk/race simulation: the city package has no nav graph
// or vehicle colliders, so the car samples the DEM height grid and pushes out of building and
// parked-car OBBs through the shared city collision index (city-collision.ts).
import { iceAt } from '../season/ice';
import { readBridges } from '../traffic/bridge-height';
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
import { createRoadTilt } from './road-tilt';
import { SURFACE_CLEARANCE_M } from './car-ground';
import type { SurfaceHeightSource } from './surface-index';
import { createCameraShake } from '../camera/shake';
import type { CameraPath } from './camera-path';
import { createChaseCamera, type ChaseCamera } from './chase-camera';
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
  type VehicleState,
} from './vehicle-dynamics';
import type { VehicleContacts } from './vehicle-contacts';
import { bodyContact } from './long-body';
import type { StuckIn } from './bog';
import { createHop, HOP_MIN_MPS, type Hop } from './stunts/hop';
import { FLOAT_MAX_MPS, rideHeight } from './water-rules';
import type { Handling } from './handling';
import type { RealCar } from './realistic';
import { createBumpRide, type Bump } from './speed-bumps';
import { createHoleRide, holeBlow } from './hole-ride';
import { DEEPEST_HOLE_M, type RoadHoles } from './potholes';
import { createRoughRide } from './rough-ride';
import { createStuckHud } from './stuck-hud';
import { nearestRoadSpot } from './tow';
import { onFlats } from './traction';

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
  /** False in flight or supported by water. */
  grounded?: boolean;
  /** Height difference between axles divided by wheelbase. */
  roadPitch?: number;
  /** Cross slope under the wheels, positive when the right side is higher, rad. */
  roadRoll?: number;
  /** Signed longitudinal speed used for the direction indicator, m/s. */
  forward?: number;
  throttle?: number;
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
  /** A route supplies acceleration and steering. Commit one swept move or remain stopped. */
  followLane(target: { x: number; z: number; yaw: number }, speed: number, steer: number): boolean;
  readonly chase: ChaseCamera;
  /** Chase camera; call instead of the walking camera while active. */
  applyCamera(camera: TargetCamera, dt: number): void;
  /** Tractors and the like cope with soft ground. */
  setOffroad(offroad: boolean): void;
  /** Number of punctured tyres on the vehicle in use, 0 to 4. */
  setPunctures(count: number): void;
  /** Pull, top speed, turning and size of the boarded model. */
  setHandling(handling: Handling): void;
  /** Additional collision probes on the nose and tail of a long vehicle. */
  setLongBody(length: number, width?: number, probeEnds?: boolean): void;
  /** Realistic figures of the boarded car; null = the arcade physics. */
  setReal(real: RealCar | null): void;
  /** Current pose for parking the car on exit. */
  pose(): { x: number; y: number; z: number; yaw: number; speed: number };
  /** Stand still without moving the car, resetting its camera or recording a crash. */
  stop(): void;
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
/** Above this approach speed the suspension dissipates some forward motion. */
const BUMP_SPEED_MPS = 6;
const BUMP_HARD_MPS = 20;
const BUMP_LOSS_PER_AXLE = 0.065;
const BUMP_SHAKE = 0.28;
const BUMP_AUDIBLE_MPS = 0.5;
const PLAIN_WHEELBASE_M = 2.6;
/** The hardest blow of a pothole: camera shake and share of the speed lost. */
const HOLE_SHAKE = 0.45;
const HOLE_LOSS = 0.05;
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
function showControls(hint: HTMLElement, arcade: boolean): void {
  hint.textContent = '';
  const control = (key: string, action: string) => {
    const group = document.createElement('span');
    const cap = document.createElement('kbd');
    cap.textContent = key;
    group.append(cap, ' ' + action);
    hint.append(group);
  };
  control('W/S', 'газ і гальма');
  control('A/D', 'кермо');
  control('Пробіл', 'дрифт');
  if (arcade) control('Shift', 'прискорення');
  control('V', 'камера');
  control('G', 'вийти');
}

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
  cameraPath?: CameraPath;
  tables?: Bump[];
  onBump?: (speed: number) => void;
  /** Broken asphalt that throws the car; without it streets are whole. */
  holes?: RoadHoles;
  /** A wheel fell into a pothole; `blow` 0…1. */
  onHole?: (blow: number) => void;
  /** The car hit something; the speed it lost, m/s. */
  onCrash?: (mps: number) => void;
  hud?: boolean;
  minimap?: boolean;
  /** Rejects a resolved substep before its position and heading are committed. */
  canMove?: (x: number, z: number, yaw: number) => boolean;
  /** Terrain under the chase camera beyond the city elevation grid. */
  cameraGround?: (x: number, z: number) => number | null;
  /** Cars and street furniture that give way when they are hit; without it cars are walls. */
  contacts?: VehicleContacts;
  roomContact?: (at: { x: number; y: number; z: number }, car: VehicleState, dt: number) => void;
  /** The car has got stuck there, or is towed away from there. */
  onStuck?: (what: StuckIn | 'tow', x: number, z: number) => void;
}

export function createDriveMode(
  scene: Scene,
  surface: DriveSurface,
  sharedCollision?: CityCollision,
  hudOptions?: DriveHudOptions,
  groundSurface: SurfaceHeightSource | null = null,
  {
    hud: showHud = true,
    cameraPath,
    minimap = true,
    canMove,
    cameraGround,
    contacts,
    roomContact,
    onStuck,
    tables = [],
    onBump: thump,
    holes,
    onHole,
    onCrash,
  }: DriveOptions = {},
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
  const holeRide = holes ? createHoleRide(holes) : null;
  const tilt = createRoadTilt(holes ? (x, z) => supportAt(x, z) - holes.depthAt(x, z) : supportAt);
  let nearProbe: NearProbe | null = null;
  const arm = createArmCollision();

  const bridgeHeightAt = readBridges(surface.bridges).heightAt;
  // A fresh pose is visible before the suspension has taken its first step.
  const deckAt = (x: number, z: number, beyond = collision.beyondBrokenRail(x, z)) =>
    beyond ? null : bridgeHeightAt(x, z);
  const restAt = (x: number, z: number, deck = deckAt(x, z)) => deck ?? supportAt(x, z);
  const bumps = createBumpRide(surface.bumps ?? [], tables);

  let x = surface.spawn.x;
  let z = surface.spawn.z;
  const car = createVehicleState(surface.spawn.yaw);
  const input: VehicleInput = { throttle: 0, steer: 0, boost: false, handbrake: false };
  const velocity = { x: 0, z: 0 };
  const motion: DriveMotion = { travel: 0, slipAngle: 0, slide: 0, steer: 0 };
  const inHouse = (x: number, z: number, radius: number): boolean =>
    collision.collideCircle(x, z, radius, undefined, true).hit;
  const chase = createChaseCamera(
    (x, z) => cameraGround?.(x, z) ?? heightAt(x, z),
    inHouse,
    cameraPath,
  );
  const shake = createCameraShake();
  const at = { x: 0, z: 0 };
  let y = restAt(x, z);
  let active = false;
  let hop: Hop | null = null;
  let onBump = false;
  let crashed = false;
  let floatOn: ((x: number, z: number) => number | null) | null = null;
  /** Downward speed after leaving a bridge through its railing, m/s. */
  let fallMps = 0;
  let floating = false;
  let radius = CAR_RADIUS;
  let endOffset = 0;
  let endRadius = 0;

  const hud = showHud && minimap ? createDriveHud(surface, hudOptions) : null;
  const hint = showHud ? document.createElement('div') : null;
  if (hint) {
    hint.id = 'bell-drive-hint';
    hint.className = 'bell-chip';
    showControls(hint, true);
    hint.style.display = 'none';
    mountHud(hint, 'bottom');
  }

  let punctures = 0;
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

  const overlap = (cx: number, cz: number, heading: number, offset: number): number => {
    const px = cx + Math.sin(heading) * offset;
    const pz = cz + Math.cos(heading) * offset;
    const touch = collision.collideCar(px, pz, endRadius, false);
    return Math.hypot(touch.x - px, touch.z - pz);
  };

  /** One substep with every collision; false when `canMove` refused it. */
  const move = (dt: number): boolean => {
    const yaw = car.yaw;
    const { throttle, boost, handbrake, nitro } = input;
    const paved = !!hop?.airborne || bridgeHeightAt(x, z) !== null;
    const event = ride.step(x, z, car, input, paved, dt);
    if (event === 'stuck' && ride.stuck) onStuck?.(ride.stuck, x, z);
    if (event === 'jolt' || event === 'stuck') shake.addTrauma(0.35);
    if (event === 'jolt') onHole?.(holeBlow(DEEPEST_HOLE_M, travelSpeed(car)));
    if (event === 'swing' || event === 'freed') shake.addTrauma(0.2);
    if (punctures && input.traction && !hop?.airborne) {
      onFlats(input.traction, punctures);
      input.boost = false;
      if (nitro) input.nitro = false;
    }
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
        if (into > CRASH_MPS) {
          crashed = true;
          onCrash?.(into);
        }
      }
    }
    at.x = pushed.x;
    at.z = pushed.z;
    const speedBefore = car.speed;
    const slipBefore = car.slip;
    contacts?.resolve(at, car, dt);
    if (roomContact) {
      const pose = { ...at, y };
      roomContact(pose, car, dt);
      at.x = pose.x;
      at.z = pose.z;
    }
    const lost = Math.hypot(car.speed - speedBefore, car.slip - slipBefore);
    if (lost > CRASH_MPS) {
      crashed = true;
      onCrash?.(lost);
    }
    const arms = arm.collide(x, z, at.x, at.z, car.yaw);
    // Only the part of the speed that pushes into the arm is lost; reversing stays free.
    if (arms.stopped) crashed = true;
    if (arms.stopped) scaleVelocity(car, travelSpeed(car) < ARM_STOP_MPS ? 0 : ARM_KEEP);
    if (
      endOffset > 0 &&
      [-endOffset, endOffset].some(
        offset => overlap(arms.x, arms.z, car.yaw, offset) > overlap(x, z, yaw, offset) + 0.001,
      )
    ) {
      stopVehicle(car);
      car.yaw = yaw;
      crashed = true;
      return false;
    }
    if (canMove && !canMove(arms.x, arms.z, car.yaw)) {
      stopVehicle(car);
      car.yaw = yaw;
      return false;
    }
    x = arms.x;
    z = arms.z;
    const travel = travelSpeed(car);
    const rideOver = bumps.step(
      x,
      z,
      car.yaw,
      input.real?.wheelbase ?? PLAIN_WHEELBASE_M,
      nearProbe,
    );
    if (!rideOver.contact && !hop?.airborne) onBump = false;
    if (rideOver.hits && !onBump && !hop?.airborne) {
      if (travel > BUMP_AUDIBLE_MPS) thump?.(travel);
      if (hop && travel > HOP_MIN_MPS) {
        hop.bump(travel);
        scaleVelocity(car, HOP_KEEP);
        onBump = true;
      } else {
        const hard = Math.min(
          1,
          Math.max(0, travel - BUMP_SPEED_MPS) / (BUMP_HARD_MPS - BUMP_SPEED_MPS),
        );
        shake.addTrauma(BUMP_SHAKE * hard);
        scaleVelocity(car, 1 - hard * BUMP_LOSS_PER_AXLE);
      }
    }
    if (holeRide) {
      const base = input.real?.wheelbase ?? PLAIN_WHEELBASE_M;
      const blow = hop?.airborne ? 0 : holeRide.step(x, z, car.yaw, base, travel);
      if (blow > 0) {
        onHole?.(blow);
        thump?.(travel * blow);
        shake.addTrauma(HOLE_SHAKE * blow);
        scaleVelocity(car, 1 - HOLE_LOSS * blow);
      }
      holeRide.settle(dt);
    }
    return true;
  };

  const mode: DriveMode = {
    setOffroad: ride.setOffroad,
    setPunctures(count) {
      punctures = count;
    },
    setHandling(handling) {
      punctures = 0;
      input.handling = handling;
      radius = handling.radius;
    },
    setLongBody(length, width = 0, probeEnds = true) {
      arm.fit(length, width);
      endRadius = width / 2;
      endOffset = probeEnds ? Math.max(0, length / 2 - endRadius) : 0;
    },
    setReal(real) {
      if (real) input.real = real;
      else delete input.real;
      if (hint) showControls(hint, !real);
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
    followLane(target, speed, steer) {
      if (!active || !endRadius) return false;
      const dx = target.x - x,
        dz = target.z - z;
      const angle = target.yaw - car.yaw;
      const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
      // The outside corner travels farther than the centre, particularly in reverse.
      const distance = Math.hypot(dx, dz) + Math.abs(turn) * endOffset;
      const steps = Math.max(1, Math.ceil(distance / MAX_STEP_M));
      let px = x,
        pz = z;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const nx = x + dx * t,
          nz = z + dz * t;
        if (
          bodyContact(collision, nx, nz, car.yaw + turn * t, endOffset, endRadius) ||
          arm.collide(px, pz, nx, nz, car.yaw + turn * t).stopped
        ) {
          stopVehicle(car);
          return false;
        }
        px = nx;
        pz = nz;
      }
      x = target.x;
      z = target.z;
      y = restAt(x, z);
      car.yaw = target.yaw;
      car.speed = speed;
      car.steer = steer;
      return true;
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
      const deck = deckAt(x, z, beyond);
      let targetY = restAt(x, z, deck);
      const bump = bumps.ride;
      if (deck === null && bump.contact && !hop?.airborne) {
        if (bump.indexed) {
          const half = (input.real?.wheelbase ?? PLAIN_WHEELBASE_M) / 2;
          const dx = Math.sin(car.yaw) * half,
            dz = Math.cos(car.yaw) * half;
          targetY = (supportAt(x - dx, z - dz) + supportAt(x + dx, z + dz)) / 2;
        } else targetY += bump.lift;
      }
      if (deck === null && !hop?.airborne) targetY += holeRide?.lift ?? 0;
      if (floatOn) {
        const ride = rideHeight(targetY, floatOn(x, z));
        const travel = travelSpeed(car);
        floating = ride > targetY;
        if (floating && Math.abs(travel) > FLOAT_MAX_MPS)
          scaleVelocity(car, FLOAT_MAX_MPS / Math.abs(travel));
        targetY = ride;
      }
      const rolling = y + (targetY - y) * (1 - Math.exp(-HEIGHT_FOLLOW_PER_S * step));
      if (fallMps > 0 || (beyond && y - targetY > FALL_FROM_M)) {
        fallMps += FALL_MPS2 * step;
        y = Math.max(targetY, y - fallMps * step);
        if (y <= targetY) fallMps = 0;
      } else y = hop ? hop.step(step, targetY, y, rolling, travelSpeed(car)) : rolling;
      if (deck !== null || bump.contact || hop?.airborne || floatOn || fallMps > 0) tilt.reset();
      else tilt.update(x, z, car.yaw, input.real?.wheelbase ?? PLAIN_WHEELBASE_M, step);
      hud?.update(x, z, car.yaw);
      stuckHud?.show(ride.stuck);
    },
    chase,
    applyCamera(camera, dt) {
      chase.apply(
        camera,
        dt,
        x,
        y,
        z,
        car.yaw,
        slipAngle(car) * car.slide,
        car.speed,
        input.throttle,
      );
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
    stop() {
      stopVehicle(car);
      input.throttle = input.steer = 0;
      input.boost = input.handbrake = false;
      delete input.nitro;
    },
    motion() {
      motion.grounded = !hop?.airborne && !floating && fallMps === 0;
      motion.roadPitch = hop?.airborne ? 0 : bumps.ride.pitch + tilt.pitch;
      motion.roadRoll = tilt.roll;
      motion.forward = car.speed;
      motion.throttle = input.throttle;
      motion.travel = travelSpeed(car);
      motion.slipAngle = slipAngle(car);
      motion.slide = car.slide;
      motion.steer = car.steer;
      return motion;
    },
    setFloat(water) {
      floatOn = water;
      floating = false;
    },
    place(nextX, nextZ, nextYaw) {
      x = nextX;
      z = nextZ;
      stopVehicle(car);
      fallMps = 0;
      ride.reset();
      stuckHud?.show(null);
      car.yaw = nextYaw;
      bumps.reset();
      holeRide?.reset();
      tilt.reset();
      arm.reset();
      hop?.reset();
      onBump = false;
      // A move by hand ends whatever trick was running.
      crashed = true;
      const groundY = restAt(x, z);
      y = rideHeight(groundY, floatOn?.(x, z) ?? null);
      floating = y > groundY;
      chase.reset();
    },
    setActive(next) {
      active = next;
      if (!next) stopVehicle(car);
      if (!next) stuckHud?.show(null);
      if (hint) hint.style.display = next ? '' : 'none';
      hud?.setActive(next);
      if (next) chase.reset();
      else chase.leave();
    },
    dispose() {
      hud?.dispose();
      stuckHud?.dispose();
      if (hint) unmountHud(hint);
    },
  };
  return mode;
}
