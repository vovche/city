// Direction markers over the game, for large screens: an icon and the distance, on the thing when
// it is in view and at the screen edge with an arrow when it is not. Like the map labels it lies
// outside the HUD regions.
import './compass.css';
import { formatDistanceKm } from '../drive/city-places';
import { placeMarker, spread, type Screen, type Seen } from './compass-math';

/** Desktop only: a mouse and room around the game. The same query is in compass.css. */
export const LARGE_SCREEN = '(min-width: 1200px) and (min-height: 700px) and (pointer: fine)';
/** A thing this near needs no marker, m. */
const HERE_M = 6;

export type MarkKind = 'quest' | 'police' | 'heli' | 'food' | 'bike' | 'boat' | 'bus' | 'station';

export interface Mark {
  id: string;
  kind: MarkKind;
  icon: string;
  seen: Seen;
  /** From the player, m. */
  far: number;
}

export interface Compass {
  /** Marks in order of importance. */
  show(marks: readonly Mark[], screen: Screen): void;
  hide(): void;
  dispose(): void;
}

export function createCompass(): Compass {
  const root = document.createElement('div');
  root.id = 'bell-compass';
  root.className = 'bell-compass';
  root.setAttribute('aria-hidden', 'true');
  document.body.append(root);
  const nodes = new Map<string, { el: HTMLElement; arrow: HTMLElement; text: HTMLElement }>();

  const node = (mark: Mark) => {
    let made = nodes.get(mark.id);
    if (made) return made;
    const el = document.createElement('div');
    el.className = `bell-compass__mark bell-compass__mark--${mark.kind}`;
    const arrow = document.createElement('i');
    arrow.className = 'bell-compass__arrow';
    const icon = document.createElement('span');
    icon.textContent = mark.icon;
    const text = document.createElement('b');
    el.append(arrow, icon, text);
    root.append(el);
    made = { el, arrow, text };
    nodes.set(mark.id, made);
    return made;
  };

  return {
    show(marks, screen) {
      root.hidden = false;
      const placed = spread(
        marks
          .filter(mark => mark.far >= HERE_M)
          .map(mark => ({ ...placeMarker(mark.seen, screen), mark })),
        screen,
      );
      const shown = new Set<string>();
      for (const { mark, x, y, edge, angle } of placed) {
        const { el, arrow, text } = node(mark);
        shown.add(mark.id);
        el.hidden = false;
        el.classList.toggle('bell-compass__mark--edge', edge);
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
        arrow.style.transform = `rotate(${angle.toFixed(2)}rad)`;
        const far = formatDistanceKm(Math.round(mark.far / 5) * 5);
        if (text.textContent !== far) text.textContent = far;
      }
      for (const [id, { el }] of nodes) if (!shown.has(id)) el.hidden = true;
    },
    hide() {
      root.hidden = true;
    },
    dispose() {
      root.remove();
    },
  };
}
