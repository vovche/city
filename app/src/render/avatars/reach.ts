// Solve a two-bone reach in the captured elbow plane, preserving the wrist rotation.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BONE } from './people-bones';
export interface HandTarget {
  x: number;
  y: number;
  z: number;
  left: boolean;
  weight: number;
}
export function handleContact(
  target: HandTarget,
  scale: number,
  place: Float64Array,
  turn: Float64Array,
) {
  const arm = target.left ? BONE.upperarm_l : BONE.upperarm_r;
  const wrist = new Vector3(target.x, target.y, target.z).scaleInPlace(1 / scale);
  const hand = Vector3.FromArray(place, 3 * (arm + 2));
  const elbow = Vector3.FromArray(place, 3 * (arm + 1));
  wrist.subtractInPlace(hand.subtract(elbow).scaleInPlace(0.24));
  reach(arm, wrist, target.weight, place, turn);
}
export function reach(
  arm: number,
  wrist: Vector3,
  weight: number,
  place: Float64Array,
  turn: Float64Array,
) {
  const pos = (i: number) => Vector3.FromArray(place, 3 * i);
  const rot = (i: number) => Quaternion.FromArray(turn, 4 * i);
  const a = pos(arm),
    b = pos(arm + 1),
    c = pos(arm + 2);
  const target = Vector3.Lerp(c, wrist, weight);
  const upper = b.subtract(a),
    lower = c.subtract(b);
  const l = upper.length(),
    r = lower.length();
  const axis = target.subtract(a);
  const d = Math.min(l + r - 0.0001, Math.max(Math.abs(l - r) + 0.0001, axis.length()));
  axis.normalize();
  const pole = upper.subtract(axis.scale(Vector3.Dot(upper, axis))).normalize();
  const along = (l * l - r * r + d * d) / (2 * d);
  const next = a
    .add(axis.scale(along))
    .add(pole.scale(Math.sqrt(Math.max(0, l * l - along * along))));
  const end = a.add(axis.scale(d));
  function align(j: number, before: Vector3, after: Vector3) {
    const q = new Quaternion();
    Quaternion.FromUnitVectorsToRef(before.normalize(), after.normalize(), q);
    turn.set(q.multiply(rot(j)).asArray(), j * 4);
  }
  align(arm, upper, next.subtract(a));
  align(arm + 1, lower, end.subtract(next));
  place.set(next.asArray(), 3 * (arm + 1));
  place.set(end.asArray(), 3 * (arm + 2));
}
