// What the debug API tells about the pedestrians.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { NpcLook } from './avatars/people-looks';
import type { Figure } from './pedestrian-figure';
import { pedestrianHeight } from './pedestrian-place';
import type { PedestrianSim } from './pedestrian-sim';

const LEVELS = ['near', 'mid', 'far'];

export interface PedestrianDebug {
  count: number;
  visible: number;
  near: number;
  density: number;
  target: number;
  forced: number | null;
  slots: {
    id: number;
    variantId: number;
    look: NpcLook;
    /** near, mid or far; none = not drawn now. */
    lod: string;
    habit: string;
    company: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    down: boolean;
    /** Stage of a walk over a zebra. */
    crossing: string | null;
  }[];
}

const rounded = (value: number, steps: number): number => Math.round(value * steps) / steps;

export function snapshotPedestrians(
  scene: Scene,
  sim: PedestrianSim,
  figures: ReadonlyMap<number, Figure>,
): PedestrianDebug {
  const camera = scene.activeCamera;
  const view = camera?.getTransformationMatrix();
  const slots: PedestrianDebug['slots'] = [];
  let visible = 0;
  let near = 0;
  for (const ped of sim.values()) {
    const figure = figures.get(ped.id);
    const lod = LEVELS[figure?.drawn ?? -1] ?? 'none';
    if (lod === 'near') near++;
    if (lod !== 'none' && view) {
      const middle = new Vector3(ped.x, ped.y + pedestrianHeight(ped.variantId) * 0.55, ped.z);
      const { x, y } = Vector3.TransformCoordinates(middle, view);
      const ahead = middle.subtract(camera!.globalPosition);
      const front = Vector3.Dot(ahead, camera!.getDirection(new Vector3(0, 0, -1))) > 0.2;
      if (front && Math.abs(x) <= 1 && Math.abs(y) <= 1) visible++;
    }
    slots.push({
      id: ped.id,
      variantId: ped.variantId,
      look: ped.look,
      lod,
      habit: figure?.habit ?? 'plain',
      company: ped.mood.company,
      x: rounded(ped.x, 10),
      y: rounded(ped.y, 100),
      z: rounded(ped.z, 10),
      yaw: rounded(ped.yaw, 100),
      down: ped.knock !== null,
      crossing: ped.crossing?.phase ?? null,
    });
  }
  return { count: sim.count(), visible, near, ...sim.info(), slots };
}
