// Where the third-person camera may go inside the church.
import { clipCameraBy } from '../indoor/view';
import { ICONOSTASIS_HALF, ICONOSTASIS_U, inRooms, toLocal } from './plan';

const CAMERA_MARGIN_M = 0.25;

export const clipCamera = clipCameraBy((x, _y, z) => {
  const { u, v } = toLocal(x, z);
  if (u > ICONOSTASIS_U - 0.6 && Math.abs(v) < ICONOSTASIS_HALF + 0.3) return false;
  const m = CAMERA_MARGIN_M;
  return inRooms(u - m, v) && inRooms(u + m, v) && inRooms(u, v - m) && inRooms(u, v + m);
});
