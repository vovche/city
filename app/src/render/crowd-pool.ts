// Crowd figures that left the street wait here, switched off, for the next pedestrian with the same
// look. Cloning a model costs several milliseconds on a phone, and a fast ride replaces the whole
// crowd every few seconds.
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { Scene } from '@babylonjs/core/scene';
import type { PeopleVariant } from './avatars/people-variants';
import { createCrowdVisual, type PedestrianVisual } from './pedestrian-visual';

/** Figures kept for reuse, all looks together; the longest unused goes first. */
const MAX_IDLE = 32;

export interface CrowdPool {
  /** The returned visual goes back to the pool when it is disposed. */
  take(container: AssetContainer, variant: PeopleVariant, name: string): PedestrianVisual;
  dispose(): void;
}

export function createCrowdPool(scene: Scene): CrowdPool {
  /** Oldest first. */
  const idle: { container: AssetContainer; visual: PedestrianVisual }[] = [];
  let disposed = false;

  return {
    take(container, variant, name) {
      let at = idle.length - 1;
      while (at >= 0 && idle[at]!.container !== container) at--;
      const visual =
        at >= 0
          ? idle.splice(at, 1)[0]!.visual
          : createCrowdVisual(scene, container, variant, name);
      visual.root.name = name;
      visual.root.setEnabled(true);
      let inUse = true;
      return {
        kind: 'crowd',
        root: visual.root,
        pose: state => visual.pose(state),
        dispose() {
          if (!inUse) return;
          inUse = false;
          if (disposed) {
            visual.dispose();
            return;
          }
          visual.root.setEnabled(false);
          idle.push({ container, visual });
          if (idle.length > MAX_IDLE) idle.shift()!.visual.dispose();
        },
      };
    },
    dispose() {
      disposed = true;
      for (const { visual } of idle) visual.dispose();
      idle.length = 0;
    },
  };
}
