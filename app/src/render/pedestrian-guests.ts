// People who come from somewhere else than the pavement: the driver pulled out of a car. A scene
// moves them first; then they are passers-by like all others. Pure.
import type { ClipName, ClipPlace } from './avatars/people-clips';
import { RIDER_ID } from '../traffic/car-cabin';
import { PEOPLE_VARIANTS, type PeopleCategory } from './avatars/people-variants';
import { flee, moveBy, scene, scold } from './pedestrian-deeds';
import { samplePath, type SidewalkNetwork, type SidewalkPath } from './pedestrian-network';
import type { SimPed } from './pedestrian-sim';

/** A person a scene has in its hands. */
export interface Guest {
  readonly id: number;
  remove?(): void;
  /** They walk on by themselves, first to the nearest pavement. */
  leave?(): void;
  /** Puts them there, in this moment of a clip. */
  hold(at: { x: number; y: number; z: number; yaw: number }, clip: ClipName, timeS: number): void;
  /** Where a clip has the pelvis of this person, m; null while the clips are not loaded. */
  placeIn(clip: ClipName, timeS: number): ClipPlace | null;
  /** They stand where the clip has brought them and go their way: angry ones scold and run. */
  release(end: ClipPlace | null, angry: boolean): void;
}

const NEAREST_STEP_M = 2;

/** The place on the pavements nearest to (x, z); null where there are none at all. */
export function nearestLane(
  { paths }: Pick<SidewalkNetwork, 'paths'>,
  x: number,
  z: number,
): { path: SidewalkPath; s: number } | null {
  let best: { path: SidewalkPath; s: number } | null = null;
  let least = Infinity;
  for (const path of paths) {
    const boxX = Math.max(path.minX - x, 0, x - path.maxX);
    const boxZ = Math.max(path.minZ - z, 0, z - path.maxZ);
    if (Math.hypot(boxX, boxZ) >= least) continue;
    for (let s = 0.5; s < path.total; s += NEAREST_STEP_M) {
      const [px, pz] = samplePath(path, s);
      const far = Math.hypot(px - x, pz - z);
      if (far >= least) continue;
      least = far;
      best = { path, s };
    }
  }
  return best;
}

const grown = PEOPLE_VARIANTS.flatMap(({ id, category }) =>
  category === 'man' || category === 'woman' ? [id * 2, id * 2 + 1] : [],
);

/** The number of a rider with this body: the n-th of a category. */
export function riderId(category: PeopleCategory, n: number): number {
  const bodies = PEOPLE_VARIANTS.filter(variant => variant.category === category);
  return RIDER_ID + bodies[n % bodies.length]!.id * 2;
}

/** The body for a driver; the same `seed` is always the same person. */
export function driverKey(seed: number, taken?: ReadonlySet<number>): number {
  if (seed >= RIDER_ID) return seed - RIDER_ID;
  const from = Math.abs(Math.imul(seed + 1, 2654435761)) % grown.length;
  for (let i = 0; i < grown.length; i++) {
    const key = grown[(from + i) % grown.length]!;
    if (!taken?.has(key)) return key;
  }
  return grown[from]!;
}

export function createGuest(
  ped: SimPed,
  placeIn: (ped: SimPed, clip: ClipName, timeS: number) => ClipPlace | null,
): Guest {
  ped.guest = true;
  ped.deed = scene();
  return {
    id: ped.id,
    hold(at, clip, timeS) {
      const { deed } = ped;
      if (deed?.kind !== 'scene') return;
      Object.assign(ped, at);
      deed.clip = clip;
      deed.atS = timeS;
    },
    placeIn: (clip, timeS) => placeIn(ped, clip, timeS),
    release(end, angry) {
      if (ped.deed?.kind !== 'scene') return;
      if (end) moveBy(ped, end);
      if (angry) ped.deed = scold(ped);
      else {
        flee(ped, null);
        ped.hurryS = 0;
      }
    },
  };
}
