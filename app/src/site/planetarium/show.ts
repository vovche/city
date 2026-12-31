// The show: one figure after another is looked for with the light pointer on the dome. Pure.
import type { Direction } from '../../sky/astronomy';
import { angleBetween, type Figure } from './figures';

/** The pointer rests on the figure this long before it counts, s. */
const HOLD_S = 0.5;

export interface SkyCaption {
  title: string;
  text: string;
  /** What the action key does now. */
  action: string;
}

export function createShow(figures: readonly Figure[], evening: string) {
  let index = 0;
  let found = false;
  let held = 0;
  let over = false;
  const figure = (): Figure => figures[index]!;
  return {
    /** Whether the figure `i` is drawn on the dome, and how brightly. */
    brightness: (i: number): number =>
      over ? 0.55 : i === index ? Number(found) : i < index ? 0.3 : 0,
    /** Names of the current figure only, of all of them at the end. */
    named: (i: number): boolean => over || (i === index && found) || (i === 0 && index === 1),
    /** The pointer is at `at`; true at the moment the figure is found. */
    look(at: Direction, dt: number): boolean {
      if (found || over) return false;
      held = angleBetween(at, figure().aim) < figure().reach ? held + dt : 0;
      found = held >= HOLD_S;
      return found;
    },
    /** The action key: shows the figure, goes on to the next, or starts anew. Returns where to look. */
    advance(): Direction | null {
      held = 0;
      if (over) {
        [index, over] = [0, false];
        found = false;
        return null;
      }
      if (!found) {
        found = true;
        return figure().aim;
      }
      if (index === figures.length - 1) over = true;
      else {
        index++;
        found = false;
      }
      return null;
    },
    caption(): SkyCaption {
      const { title, hint, fact } = figure();
      if (over)
        return {
          title: `Небо над Охтиркою: ${evening}, 22:00`,
          text: 'Спробуйте знайти ці сузір’я надворі ясного вечора.',
          action: 'спочатку',
        };
      const place = `${index + 1} з ${figures.length}`;
      return found
        ? { title: `${title} · ${place}`, text: fact, action: 'наступне' }
        : { title: `Знайдіть: ${title} · ${place}`, text: hint, action: 'показати' };
    },
  };
}
export type Show = ReturnType<typeof createShow>;
