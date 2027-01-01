// What moves in the city besides the player: traffic, pedestrians, level crossings and the train.
import { STREET_CARS } from '../net/street';
import { seasonNow } from '../season/state';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createCityPedestrians } from '../render/city-pedestrians';
import { weatherNow } from '../weather/state';
import { wetAt } from './wet';
import type { GroundProbe } from '../render/pedestrian-ground';
import type { PedestrianSurface } from '../render/pedestrian-network';
import { GROUND_KIND } from '../render/city/ground-kinds';
import type { WalkingVehicle } from '../drive/city-collision';
import type { FleetCar } from '../drive/car-fleet';
import { createStandingCars } from '../traffic/standing-cars';
import type { RoadBody } from '../traffic/traffic-bodies';
import { carDimensions } from '../traffic/car-model';
import { bodyDriverId, CAR_CABINS } from '../traffic/car-cabin';
import { routeBusKind } from '../bus/seats';
import { frontWheelAngle } from '../drive/hero/hero-car';
import { carRenderer } from '../traffic/car-renderer';
import { createTraffic, TRAFFIC_LIMIT } from '../traffic/traffic';
import { tone } from '../audio/synth';
import { loadCars } from './city-ground';
import { drivenSize } from './driving';
import { roadRules } from './road-rules';
import type { PedestrianTraffic } from './city-impacts';
import type { PageCity } from './page-city';
import type { DrivenCar, Session } from './session';

/** A horn is heard this far, m, and is never louder than this. */
const HORN_REACH_M = 60;
const HORN_GAIN = 0.1;

/** Two short friendly beeps, quieter with distance. */
function honk(s: Session, x: number, z: number): void {
  const eye = s.scene.activeCamera?.globalPosition;
  const distance = eye ? Math.hypot(x - eye.x, z - eye.z) : HORN_REACH_M;
  const gain = HORN_GAIN * (1 - distance / HORN_REACH_M);
  if (gain <= 0) return;
  s.audio.play({ sound: 'horn', gain }, voice => {
    for (const at of [0, 0.19]) {
      for (const pitch of [392, 494]) {
        const hz = { fromHz: pitch, toHz: pitch };
        tone(voice, { type: 'triangle', ...hz, seconds: 0.16, gain: 0.5, at });
      }
    }
  });
}

const NO_CARS: readonly FleetCar[] = [];

const BENCHMARK_SEED = 62891;

export function startTraffic(s: Session): void {
  const addStandingCars = createStandingCars<FleetCar>(car => carDimensions(car.kind, car.model));
  s.traffic = createTraffic(s.scene, s.surface!, {
    library: loadCars(s),
    surface: s.surfaceIndex,
    roomSeed: s.params.benchmark ? BENCHMARK_SEED : s.friends?.clock.seed,
    following: () => !!s.friends?.following(),
    capacity: s.friends ? STREET_CARS : TRAFFIC_LIMIT.high,
    limit: s.friends ? STREET_CARS : TRAFFIC_LIMIT[s.quality.get()],
    fences: s.collision!.visitFences,
    collide: box => s.collision!.collideBody(box),
    transit: (eye, cars, player, walker, held) => s.buses?.transit(eye, cars, player, walker, held),
    parked: add => {
      // A neighbour driving into a queue is an obstacle for our drivers too.
      if (s.friends)
        for (const { to, length, width, vx, vz } of s.friends.roadCars())
          add({ x: to.x, z: to.z, yaw: to.yaw, length, width, vx, vz });
      if (s.postArea) add(s.postArea);
      if (s.patrolArea) add(s.patrolArea);
      if (s.custodyArea) add(s.custodyArea);
      addStandingCars(
        s.scene.activeCamera?.globalPosition ?? null,
        s.destruction?.forEachDisplaced,
        s.fleet?.list() ?? NO_CARS,
        add,
      );
    },
    rules: roadRules(s),
    people: add => {
      for (const ped of s.pedestrians?.people() ?? [])
        add(ped.x, ped.y, ped.z, ped.crossing?.margin ?? 0);
    },
    patrolNear: (x, z, radius) => {
      for (const patrol of s.law?.policeCars() ?? []) {
        const p = patrol.motor.pose();
        if (Math.hypot(p.x - x, p.z - z) < radius) return true;
      }
      return false;
    },
    onHorn: (x, z) => honk(s, x, z),
    onProblem: message => console.warn(message),
  });
  // Crossings may finish loading before or after traffic; both sides wire the arms.
  s.traffic?.setObstacles(s.roadObstacles());
}

const player: RoadBody = { x: 0, z: 0, yaw: 0, length: 0, width: 0, vx: 0, vz: 0 };
let measured: DrivenCar | null = null;

/** The driven car as the other drivers see it; null on foot. The object is reused. */
function playerOnRoad(s: Session): RoadBody | null {
  if (!s.driveActive || !s.drive || !s.drivenCar) return null;
  if (measured !== s.drivenCar) {
    measured = s.drivenCar;
    const { length, width } = drivenSize(s);
    player.length = length;
    player.width = width;
  }
  const { x, y, z, yaw, speed } = s.drive.pose();
  player.x = x;
  player.y = y;
  player.z = z;
  player.yaw = yaw;
  player.vx = -Math.sin(yaw) * speed;
  player.vz = -Math.cos(yaw) * speed;
  return player;
}

/** One step of the traffic round the camera at `eye`. */
export function updateTraffic(s: Session, dt: number, eye: Vector3, held = false): void {
  const walker = s.buses?.aboard() ? null : s.walkerOnRoad();
  const driver = playerOnRoad(s);
  const centre = s.friends && (driver ?? walker);
  if (s.traffic) s.traffic.update(dt, centre ?? eye, walker, driver, undefined, held);
  else s.buses?.transit(eye, [], driver, walker, held);
}

/** Snapshot rendered vehicle poses, including traffic waiting at a light. */
export function updateWalkingVehicles(s: Session, eye: Vector3): void {
  const collision = s.collision;
  if (!collision) return;
  const vehicles: WalkingVehicle[] = [...(s.friends?.roadCars() ?? [])];
  s.traffic?.forEachNearbyCar(eye.x, eye.z, 1000, ({ to, length, width, height }) => {
    vehicles.push({ to: { ...to }, length, width, height });
  });
  if (s.driveActive && s.drive) vehicles.push({ to: s.drive.pose(), ...drivenSize(s) });
  for (const car of s.law?.policeCars() ?? []) vehicles.push({ to: car.motor.pose(), ...car.spec });
  for (const { car, ...to } of s.stationPatrols) vehicles.push({ to, ...car.spec });
  for (const bus of s.buses?.roadBodies() ?? []) {
    const y = s.surfaceIndex.heightAt(bus.x, bus.z) ?? collision.walkHeight(bus.x, bus.z);
    vehicles.push({ to: { ...bus, y }, length: bus.length, width: bus.width, height: 3.25 });
  }
  collision.setWalkingVehicles(vehicles);
}

/** People keep to paving and paths, as the maps of the shown tiles tell. */
function pageGround(s: Session, city: PageCity): GroundProbe {
  return {
    isWalkable(x, z) {
      const kind = city.kindAt(x, z);
      return kind === GROUND_KIND.paving || kind === GROUND_KIND.path;
    },
    surfaceYAt: s.surfaceIndex.heightAt,
  };
}

export function startPedestrians(s: Session): void {
  s.pedestrians = createCityPedestrians(s.scene, s.collision!, s.surface as PedestrianSurface, {
    roomSeed: s.params.benchmark ? BENCHMARK_SEED : s.friends?.clock.seed,
    following: () => !!s.friends?.following(),
    quality: () => s.quality.get(),
    time: s.params.time,
    sun: s.lighting.sun,
    drivers: visit => s.buses?.forEachDriver(visit),
    carDrivers: (eye, visit) => {
      const own = s.driveActive && !s.replays?.playing ? s.drivenCar : null;
      const player = own ? bodyDriverId(own.mesh.uniqueId) : -1;
      const { wheel } = s.playerCamera;
      const inside = s.drive?.chase.view === 'cockpit';
      let shown = false;
      const drivers = carRenderer(s.scene).forEachDriver;
      drivers?.(eye, (id, world, seat, steer, officer, body) => {
        if (id === player) {
          shown = wheel.drive(seat, world, steer, inside);
          if (body) body.seatTravel = wheel.travel;
        } else if (id !== s.stage?.driver) visit(id, world, seat, steer, officer);
      });
      s.vanDriver?.(eye, visit);
      // Classic cars have no driver pass. Only pose the local driver, using the same seat.
      const seat =
        own && (routeBusKind(own.model) ?? (!drivers && own.model && CAR_CABINS[own.model]));
      if (
        own &&
        seat &&
        s.drive &&
        own.mesh.isEnabled() &&
        Vector3.Distance(own.mesh.position, eye) < 18
      )
        shown = wheel.drive(
          seat,
          own.mesh.computeWorldMatrix(),
          frontWheelAngle(s.drive.motion()),
          inside,
        );
      if (!shown) wheel.hide();
    },
    onBlow: from => s.brawl?.onBlow(from),
    onKnock(officer) {
      s.law?.offence(officer ? 'runOverOfficer' : 'runOver');
      s.exam?.knock();
    },
    wet: wetAt(s),
    rules: roadRules(s),
    raining: () => weatherNow.kind === 'rain' && !seasonNow.winter,
    ...(s.city && { ground: pageGround(s, s.city) }),
  });
}

/** Keep drawing the crowd as the viewer turns, including during the minute of silence. */
export function updatePedestrians(s: Session, dt: number, impacts: PedestrianTraffic | null): void {
  if (!s.pedestrians) return;
  const camera = s.scene.activeCamera;
  const { x, z, yaw } = s.current ?? { x: 0, z: 0, yaw: 0 };
  if (!camera) {
    s.pedestrians.update(dt, x, z, yaw, impacts?.moving, impacts?.stoppedCar, !impacts);
    return;
  }
  const direction = camera.getDirection(new Vector3(0, 0, -1));
  const horizontal = Math.hypot(direction.x, direction.z);
  const facing =
    horizontal > 0.05 ? Math.atan2(-direction.x / horizontal, -direction.z / horizontal) : yaw;
  s.pedestrians.update(
    dt,
    s.friends ? x : camera.position.x,
    s.friends ? z : camera.position.z,
    facing,
    impacts?.moving,
    impacts?.stoppedCar,
    !impacts,
  );
}

/** Runs a decorative step: the city must stay playable without it. */
export function optional(name: string, action: () => void): void {
  try {
    action();
  } catch (error) {
    console.warn(`${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Barrier arms, flashing lamps and the train: after the first frame, never blocking it. */
export async function loadCrossings(s: Session): Promise<void> {
  const generation = ++s.crossingGeneration;
  try {
    const { loadCrossingDynamics } = await import('../drive/crossing-dynamics');
    const loaded = await loadCrossingDynamics(
      s.scene,
      s.cityRoot + '/crossings.json',
      s.friends?.clock.elapsed,
    );
    if (s.scene.isDisposed || generation !== s.crossingGeneration) {
      loaded?.dispose();
      return;
    }
    s.crossings = loaded;
    s.drive?.setObstacles(s.roadObstacles());
    s.traffic?.setObstacles(s.roadObstacles());
  } catch (error) {
    console.warn(`crossings: ${String(error)}`);
  }
}
