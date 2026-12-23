// What moves in the city besides the player: traffic, pedestrians, level crossings and the train.
import { createCityPedestrians } from '../render/city-pedestrians';
import type { PedestrianSurface } from '../render/pedestrian-network';
import { createTraffic } from '../traffic/traffic';
import { loadCars } from './city-ground';
import type { Session } from './session';

export function startTraffic(s: Session): void {
  s.traffic = createTraffic(s.scene, s.surface!, {
    library: loadCars(s),
    surface: s.surfaceIndex,
    onProblem: message => console.warn(message),
  });
  // Crossings may finish loading before or after traffic; both sides wire the arms.
  s.traffic?.setObstacles(s.crossings?.obstacles ?? null);
}

export function startPedestrians(s: Session): void {
  s.pedestrians = createCityPedestrians(s.scene, s.collision!, s.surface as PedestrianSurface);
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
