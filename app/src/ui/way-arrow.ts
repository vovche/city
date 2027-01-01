// «↗ 120 м»: the way to a place from where the camera looks.
import { formatDistanceKm } from '../drive/city-places';
import { nearest } from './compass-math';

const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

interface Flat {
  x: number;
  z: number;
}

/** Only where it is: ↑ ahead, → to the right. */
export function arrowTo(eye: Flat, look: Flat, to: Flat): string {
  const dx = to.x - eye.x;
  const dz = to.z - eye.z;
  const angle = Math.atan2(look.x * dz - look.z * dx, look.x * dx + look.z * dz);
  return ARROWS[(Math.round(angle / (Math.PI / 4)) + 8) % 8]!;
}

export function wayArrow(eye: Flat, look: Flat, to: Flat): string {
  const far = Math.hypot(to.x - eye.x, to.z - eye.z);
  if (far < 5) return 'поруч';
  const away = Math.round(far / 5) * 5;
  return `${arrowTo(eye, look, to)} ${formatDistanceKm(away)}`;
}

/** The way to the closest of the places; empty in a town that has none. */
export function wayToNearest(places: readonly Flat[], eye: Flat, look: Flat): string {
  const place = nearest(places, eye);
  return place ? wayArrow(eye, look, place) : '';
}
