// What moves in the city besides the player: traffic, pedestrians, level crossings and the train.
import { seasonNow } from '../season/state';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createCityPedestrians } from '../render/city-pedestrians';
import { weatherNow } from '../weather/state';
import { wetAt } from './wet';
import type { GroundProbe } from '../render/pedestrian-ground';
import type { PedestrianSurface } from '../render/pedestrian-network';
import { GROUND_KIND } from '../render/city/ground-kinds';
import type { FleetCar } from '../drive/car-fleet';
import { createStandingCars } from '../traffic/standing-cars';
import type { RoadBody } from '../traffic/traffic-bodies';
import { carDimensions } from '../traffic/car-model';
import { createTraffic, TRAFFIC_LIMIT } from '../traffic/traffic';
import { tone } from '../audio/synth';
import { loadCars } from './city-ground';
import { drivenSize } from './driving';
import { roadRules } from './road-rules';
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

export function startTraffic(s: Session): void {
  const addStandingCars = createStandingCars<FleetCar>(car => carDimensions(car.kind, car.model));
  s.traffic = createTraffic(s.scene, s.surface!, {
    library: loadCars(s),
    surface: s.surfaceIndex,
    capacity: TRAFFIC_LIMIT.high,
    limit: TRAFFIC_LIMIT[s.quality.get()],
    collide: (x, z, radius) => s.collision!.collideCircle(x, z, radius),
    parked: add =>
      addStandingCars(
        s.scene.activeCamera?.globalPosition ?? null,
        s.destruction?.forEachDisplaced,
        s.fleet?.list() ?? NO_CARS,
        add,
      ),
    rules: roadRules(s),
    people: add => {
      for (const ped of s.pedestrians?.people() ?? [])
        add(ped.x, ped.y, ped.z, ped.crossing?.margin ?? 0);
    },
    onHorn: (x, z) => honk(s, x, z),
    onProblem: message => console.warn(message),
  });
  // Crossings may finish loading before or after traffic; both sides wire the arms.
  s.traffic?.setObstacles(s.crossings?.obstacles ?? null);
}

const player: Required<RoadBody> = { x: 0, z: 0, yaw: 0, length: 0, width: 0, vx: 0, vz: 0 };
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
  const { x, z, yaw, speed } = s.drive.pose();
  player.x = x;
  player.z = z;
  player.yaw = yaw;
  player.vx = -Math.sin(yaw) * speed;
  player.vz = -Math.cos(yaw) * speed;
  return player;
}

/** One step of the traffic round the camera at `eye`. */
export function updateTraffic(s: Session, dt: number, eye: Vector3): void {
  s.traffic?.update(dt, eye, s.walkerOnRoad(), playerOnRoad(s) ?? s.buses?.roadBody());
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
    quality: () => s.quality.get(),
    time: s.params.time,
    sun: s.lighting.sun,
    onBlow: from => s.brawl?.onBlow(from),
    onKnock: (at, officer) => s.law?.knocked(at, officer),
    wet: wetAt(s),
    rules: roadRules(s),
    raining: () => weatherNow.kind === 'rain' && !seasonNow.winter,
    ...(s.city && { ground: pageGround(s, s.city) }),
  });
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
    const loaded = await loadCrossingDynamics(s.scene, s.cityRoot + '/crossings.json');
    if (s.scene.isDisposed || generation !== s.crossingGeneration) {
      loaded?.dispose();
      return;
    }
    s.crossings = loaded;
    s.drive?.setObstacles(loaded?.obstacles ?? null);
    s.traffic?.setObstacles(loaded?.obstacles ?? null);
  } catch (error) {
    console.warn(`crossings: ${String(error)}`);
  }
}
