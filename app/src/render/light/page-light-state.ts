// Whether a scene stands in the light of the pages, for code that classic mode loads too: it knows
// nothing of the shaders behind it.
import type { Scene } from '@babylonjs/core/scene';
import type { GroundShades } from './babylon-light-shades';

/** The fourth number of a vehicle's size among the shades: what lies on the ground. */
export const VEHICLE_KIND = { car: 0, block: 1, beam: 2 } as const;
/**
 * Colours of effects over 1 shine by themselves on pages; a spark is its colour times this, because
 * light has no upper end there.
 */
export const SPARK_SHINE = 3;

interface PageLight {
  /** What the moving things do to the ground; null until the town is there. */
  readonly shades: GroundShades | null;
}

const lights = new WeakMap<Scene, PageLight>();

/** `null` takes the scene out again. */
export function setPageLight(scene: Scene, light: PageLight | null): void {
  if (light) lights.set(scene, light);
  else lights.delete(scene);
}

export const hasPageLight = (scene: Scene): boolean => lights.has(scene);

/** The layer that draws the shades of moving things; null outside of the pages. */
export const groundShades = (scene: Scene): GroundShades | null =>
  lights.get(scene)?.shades ?? null;
