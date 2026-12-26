import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { PlayerBody } from './player-wardrobe';
import type { Food } from '../../game/economy';
// Centres of the painted lip vertices relative to Head, normalised to the author rig.
export const lips: Record<PlayerBody, Vector3> = {
  youth: new Vector3(0, -0.033, 0.111),
  girl13: new Vector3(0, -0.037, 0.113),
  boy: new Vector3(0, -0.029, 0.134),
  girl: new Vector3(0, -0.016, 0.115),
};
// Humans rest axes, from wrist to middle knuckle and into the palm, in GLB coordinates.
const fingers = new Vector3(-0.4308, -0.4713, 0.7696).normalize();
const palm = new Vector3(0.7557, -0.6545, 0.0222).normalize();
const thumb = Vector3.Cross(fingers, palm).normalize();
const leftFingers = fingers.multiplyByFloats(-1, 1, 1);
const leftPalm = palm.multiplyByFloats(-1, 1, 1);
function grip(f: Vector3, p: Vector3, along: number, depth: number, axis: Vector3) {
  const x = Vector3.Cross(axis, axis === f ? p : f).normalize();
  return {
    offset: f.scale(along).addInPlace(p.scale(depth)),
    turn: Quaternion.RotationQuaternionFromAxis(x, axis, Vector3.Cross(x, axis)),
  };
}
export const bowlGrip = grip(leftFingers, leftPalm, 0.081, 0.061, leftPalm);
export function gripOf(food: Food) {
  if (food.eating === 'eat_bowl')
    return grip(fingers, palm, food.id === 'varenyky' ? 0.083 : 0.077, 0.024, fingers);
  const drop =
    food.id === 'water'
      ? 0.085
      : food.eating === 'drink'
        ? 0
        : food.id === 'sandwich'
          ? 0.016
          : 0.01;
  const held = grip(fingers, palm, food.id === 'water' ? 0.065 : 0.081, 0.046, thumb);
  held.offset.subtractInPlace(thumb.scale(drop));
  return held;
}

export const tip = {
  drink: fingers.scale(0.05).add(palm.scale(0.046)).add(thumb.scale(0.092)),
  eat_bite: fingers.scale(0.054).add(palm.scale(0.046)).add(thumb.scale(0.038)),
  eat_bowl: fingers.scale(0.248).add(palm.scale(0.024)),
};
export const soup = bowlGrip.offset.add(leftPalm.scale(0.025));
