import { mountHud, unmountHud } from './hud-regions';
import { wayArrow } from './way-arrow';
import type { Waypoint } from './waypoint';

const REFRESH_MS = 100;

export function createWaypointHud(
  getPose: () => { x: number; z: number } | null,
  getLook: () => { x: number; z: number } | undefined,
) {
  const root = document.createElement('div');
  root.className = 'bell-waypoint';
  root.hidden = true;
  const name = document.createElement('span');
  const direction = document.createElement('b');
  root.append(name, direction);
  mountHud(root, 'top-left');
  let next = 0;

  return {
    update(target: Waypoint | null) {
      if (!target) {
        if (!root.hidden) root.hidden = true;
        return;
      }
      const now = performance.now();
      if (!root.hidden && now < next) return;
      next = now + REFRESH_MS;
      const pose = getPose();
      const look = getLook();
      root.hidden = !pose || !look;
      if (!pose || !look) return;
      if (name.textContent !== target.label) name.textContent = target.label;
      const way = wayArrow(pose, look, target);
      if (direction.textContent !== way) direction.textContent = way;
    },
    dispose: () => unmountHud(root),
  };
}
