// «↗ 120 м»: the way to a place from where the camera looks.
import { formatDistanceKm } from '../drive/city-places';

const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

export function wayArrow(
  eye: { x: number; z: number },
  look: { x: number; z: number },
  to: { x: number; z: number },
): string {
  const dx = to.x - eye.x;
  const dz = to.z - eye.z;
  const far = Math.hypot(dx, dz);
  if (far < 5) return 'поруч';
  const angle = Math.atan2(look.x * dz - look.z * dx, look.x * dx + look.z * dz);
  const turn = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
  const away = Math.round(far / 5) * 5;
  return `${ARROWS[turn]} ${formatDistanceKm(away)}`;
}
