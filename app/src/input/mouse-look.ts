// Mouse preferences shared by the walking and the free camera; set from the settings.
export const mouseLook = { speed: 1, invertY: false };

/** Mouse movement in pixels after the player's sensitivity and vertical inversion. */
export function scaleMouse(dx: number, dy: number): [number, number] {
  return [dx * mouseLook.speed, dy * mouseLook.speed * (mouseLook.invertY ? -1 : 1)];
}
