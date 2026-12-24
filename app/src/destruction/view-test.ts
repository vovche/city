// Could the player see a place right now? Broken things come back only behind the player's back.
import type { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

/** Further away nobody notices a sign standing up again, m. */
const NOTICE_M = 160;
/** Closer than this everything counts as seen, m. */
const BESIDE_M = 12;
/** Cosine of the half angle that counts as in view: wider than any screen. */
const VIEW_COS = 0.35;

export function createViewTest(scene: Scene): (x: number, z: number) => boolean {
  // The city is right-handed: a camera looks along −z of its own axes.
  const ahead = scene.useRightHandedSystem ? new Vector3(0, 0, -1) : new Vector3(0, 0, 1);
  const direction = new Vector3();
  return (x, z) => {
    const camera = scene.activeCamera;
    if (!camera) return false;
    const dx = x - camera.globalPosition.x;
    const dz = z - camera.globalPosition.z;
    const distance = Math.hypot(dx, dz);
    if (distance > NOTICE_M) return false;
    if (distance < BESIDE_M) return true;
    camera.getDirectionToRef(ahead, direction);
    const flat = Math.hypot(direction.x, direction.z);
    // Straight down: the whole neighbourhood is on the screen.
    if (flat < 0.1) return true;
    return (dx * direction.x + dz * direction.z) / (distance * flat) > VIEW_COS;
  };
}
