import { formatDistanceKm } from '../drive/city-places';
import type { CityMapPose } from './city-map';
import type { Waypoint } from './waypoint';

/** Browsing the map never changes a pinned destination until the player confirms it. */
export function createMapSelection(
  stage: HTMLElement,
  info: HTMLElement,
  canPin: boolean,
  close: () => void,
  travel: () => void,
) {
  let selected: Waypoint | null = null;
  let active: Waypoint | null = null;

  const bar = document.createElement('div');
  bar.className = 'bell-map__selection';
  bar.hidden = true;
  const text = document.createElement('div');
  text.className = 'bell-map__selection-text';
  const title = document.createElement('strong');
  const subtitle = document.createElement('span');
  const distance = document.createElement('b');
  text.append(title, subtitle);
  const go = document.createElement('button');
  go.type = 'button';
  go.className = 'bell-button bell-map__selection-go';
  go.addEventListener('click', travel);
  const pin = document.createElement('button');
  pin.type = 'button';
  pin.className = 'bell-button bell-map__selection-pin';
  pin.title = 'Показувати напрямок і відстань по прямій';
  bar.append(text, distance, pin, go);
  stage.append(bar);

  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'bell-map__chip bell-map__clear-pin';
  clear.hidden = true;
  clear.setAttribute('aria-label', 'Зняти мітку');
  clear.title = 'Зняти мітку';
  const activeName = document.createElement('span');
  clear.append('◆ ', activeName, ' ×');
  info.prepend(clear);

  const sync = () => {
    clear.hidden = !active;
    activeName.textContent = active?.label ?? '';
    pin.hidden =
      !canPin || (active !== null && active.x === selected?.x && active.z === selected.z);
    pin.textContent = active ? 'Замінити мітку' : 'Поставити мітку';
  };
  pin.addEventListener('click', () => {
    active = selected;
    sync();
    close();
  });
  clear.addEventListener('click', () => {
    active = null;
    sync();
  });

  return {
    waypoint: () => active,
    show(target: Waypoint | null, detail?: string) {
      selected = target;
      bar.hidden = !target;
      if (!target) return;
      title.textContent = target.label;
      subtitle.textContent = detail ?? '';
      go.textContent = detail ? 'Перейти' : 'Перейти сюди';
      sync();
    },
    update(pose: CityMapPose | null) {
      if (!selected) return;
      const label = pose
        ? formatDistanceKm(Math.hypot(selected.x - pose.x, selected.z - pose.z))
        : '';
      if (distance.textContent !== label) distance.textContent = label;
    },
  };
}
