import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { hiddenBuildingMask } from '../building-mask';
import { cityViewMode } from '../city-view';
import { viewSlice } from '../view-clip';

/**
 * Editor view state that the replacement shader does not implement. It is honoured by drawing
 * the original buildings instead, whose materials carry the mask, slice and view plugins.
 */
export function readEditorView(scene: Scene) {
  const { count, quads } = hiddenBuildingMask(scene);
  return { count, quads, plain: cityViewMode(scene) !== 'reality' || viewSlice(scene) !== null };
}

/** True when the point lies inside one of the hidden convex footprints (world x, z). */
export function isMasked(view: ReturnType<typeof readEditorView>, { x, z }: Vector3) {
  const { count, quads } = view;
  for (let base = 0; base < count * 8; base += 8) {
    let left = false;
    let right = false;
    for (let i = 0; i < 8; i += 2) {
      const ax = quads[base + i]!;
      const az = quads[base + i + 1]!;
      const bx = quads[base + ((i + 2) % 8)]!;
      const bz = quads[base + ((i + 3) % 8)]!;
      const cross = (bx - ax) * (z - az) - (bz - az) * (x - ax);
      if (cross > 0) left = true;
      else if (cross < 0) right = true;
    }
    if (!(left && right)) return true;
  }
  return false;
}
