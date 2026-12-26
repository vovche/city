// Retarget the last centimetres of the reach to the posed face or bowl. The authored
// wrist orientation and elbow plane survive. The food stays rigid in the hand.
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { reach } from './reach';
import { BONE } from './people-bones';
import { soup, tip, lips } from './meal-grip';
import type { CrowdPose } from './crowd-pose';

function contact(t: number, from: number, to: number) {
  const u = Math.max(0, Math.min(1, 1 - Math.max(from - t, t - to, 0) / 0.26));
  return u * u * (3 - 2 * u);
}

export function mealContact(
  { act, actS: t, actWeight }: CrowdPose,
  hip: number,
  place: Float64Array,
  turn: Float64Array,
  body: keyof typeof lips = 'youth',
) {
  if (
    !actWeight ||
    (act !== 'drink' && act !== 'eat_bite' && act !== 'eat_bowl' && act !== 'sit_eat')
  )
    return;
  const seated = act === 'sit_eat';
  const phase = t % (seated ? 2.2 : 1.3);
  const dip = seated
    ? contact(phase, 0.33, 0.37)
    : act === 'eat_bowl' && t < 3.8
      ? contact(phase, 0.6, 0.64)
      : 0;
  const mouth = seated
    ? contact(phase, 1.15, 1.55)
    : act === 'drink'
      ? contact(t, 1, 2) + contact(t, 3.2, 3.9)
      : act === 'eat_bite'
        ? contact(t, 0.95, 1.2) + contact(t, 2.75, 3)
        : contact(t, 1.2, 1.4) + contact(t, 2.5, 2.7) + contact(t, 3.8, 4);
  const weight = actWeight * Math.max(dip, mouth);
  if (!weight) return;
  const pos = (i: number) => Vector3.FromArray(place, 3 * i);
  const rot = (i: number) => Quaternion.FromArray(turn, 4 * i);
  const offset = (i: number, local: Vector3) =>
    local.scale(hip / 1.0254).applyRotationQuaternionInPlace(rot(i));
  const goal =
    dip > mouth
      ? pos(BONE.hand_l).add(offset(BONE.hand_l, soup))
      : pos(BONE.head).add(offset(BONE.head, lips[body]));
  reach(
    BONE.upperarm_r,
    goal.subtract(offset(BONE.hand_r, tip[seated ? 'eat_bowl' : act])),
    weight,
    place,
    turn,
  );
}
