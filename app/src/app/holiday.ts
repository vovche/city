// The day's quest in the running game: its things stand near the centre, are drawn when the camera
// is close, and answer to the action key. Progress is kept in this browser.
import { today } from '../calendar/calendar';
import { pickSpots, roadPay, routeM, type PoolSpot, type Spot } from '../calendar/placement';
import { complete, open, parseBook, progressOf, solve, targets } from '../calendar/quest';
import POOL from '../calendar/spots.json';
import { formatDistanceKm } from '../drive/city-places';
import { isPrint } from '../render/holiday-prints';
import { setSnow } from '../render/snow';
import { createHolidayThings, type HolidayThings, type Placed } from '../render/holiday-mesh';
import { createCard, createHolidayUi, type Card } from '../ui/holiday-ui';
import { wayArrow } from '../ui/way-arrow';
import type { Session } from './session';

const KEY = 'bell.calendar';
const DRAW_M = 160;
const REDRAW_S = 0.3;
/** Snow round each place of a winter quest, m: all one sees from the things. */
const SNOW_M = 110;
/** Reach to the middle of a thing, m. */
const REACH_M = 1.8;
const MARKER_M = 3.4;

export interface Holiday {
  /** Once a frame. */
  frame(): void;
  /** Writes into the hint when a thing is within reach. */
  prompt(hint: HTMLElement): void;
  /** The action key; false when no thing is concerned. */
  toggle(): boolean;
  /** The card of the menu. */
  card: Card;
  /** The day's places for the city map. */
  pins(): readonly QuestPin[];
}

export interface QuestPin extends Spot {
  label: string;
  done: boolean;
}

export function createHoliday(s: Session, storage: Storage | null): Holiday {
  const now = today(new Date(), s.params.date);
  const book = parseBook(storage?.getItem(KEY) ?? null);
  const progress = now ? progressOf(book, now.key) : { done: [], paid: false };
  let spots: PoolSpot[] | null = null;
  let bonus = 0;
  const where = (i: number): string => {
    const spot = spots?.[i];
    const start = s.surface?.spawn;
    if (!spot || !start) return '';
    return `${spot.area}, ${formatDistanceKm(Math.hypot(spot.x - start.x, spot.z - start.z))} від центру`;
  };
  /** Once the town's ground is known. */
  const place = (): PoolSpot[] | null => {
    const start = s.surface?.spawn;
    if (spots || !now || !start) return spots;
    const goal = !!now.day.goal;
    spots = pickSpots(now.key, start, POOL, now.day.steps.length, goal);
    bonus = roadPay(routeM(start, spots, goal));
    if (now.day.snow) setSnow(spots, SNOW_M);
    return spots;
  };
  const card = createCard(now?.day ?? null, {
    progress: () => progress,
    reward: () => (now ? now.day.reward + (place() ? bonus : 0) : 0),
    where: i => (place() ? where(i) : ''),
  });
  if (!now || s.params.mode === 'build')
    return { frame() {}, prompt() {}, toggle: () => false, card, pins: () => [] };

  const { day } = now;
  const all = targets(day);
  let things: HolidayThings | null = null;
  let next = 0;
  let greeted = false;
  const ui = createHolidayUi(day, {
    openCard: () => s.settings.open('today'),
    onOpen: () => s.setKeyboardOwner('quest', true),
    onClose: () => s.setKeyboardOwner('quest', false),
    paused: () => s.owns('settings'),
  });
  s.onDispose(() => {
    setSnow([], 0);
    ui.dispose();
    things?.dispose();
  });

  const nearest = (): number => {
    const walker = s.walker;
    if (!spots || !walker || !s.onFoot() || walker.aloft() || walker.riding()) return -1;
    const { x, z, grounded } = walker.get();
    if (!grounded) return -1;
    return spots.findIndex(
      (spot, i) => open(day, progress, i) && Math.hypot(spot.x - x, spot.z - z) < REACH_M,
    );
  };

  /** «📅 name · 2/5 · ↗ 120 м»: the way to the nearest open thing from where the camera looks. */
  const line = (): string => {
    const head = `📅 ${day.name} · ${progress.done.length}/${all.length}`;
    if (complete(day, progress)) return `📅 ${day.name} · виконано ✓`;
    const camera = s.scene.activeCamera;
    if (!camera || !spots) return head;
    const eye = camera.globalPosition;
    let best = Infinity;
    let at: PoolSpot | null = null;
    spots.forEach((spot, i) => {
      const away = Math.hypot(spot.x - eye.x, spot.z - eye.z);
      if (away < best && open(day, progress, i)) [best, at] = [away, spot];
    });
    if (!at) return head;
    const { area } = at as PoolSpot;
    return `${head} · ${wayArrow(eye, camera.getForwardRay().direction, at)} · ${area}`;
  };

  const draw = (): void => {
    const eye = s.scene.activeCamera?.globalPosition;
    const walker = s.walker;
    if (!eye || !walker || !spots) return;
    const shown: Placed[] = [];
    spots.forEach(({ x, z }, i) => {
      if (Math.hypot(x - eye.x, z - eye.z) > DRAW_M) return;
      const step = all[i]!;
      const shape = progress.done.includes(i) ? (step.after ?? step.shape) : step.shape;
      if (shape === 'none') return;
      const y = walker.groundAt(x, z);
      // Prints lie along the slope of the ground.
      const slope = (dx: number, dz: number): number =>
        Math.atan((walker.groundAt(x + dx, z + dz) - walker.groundAt(x - dx, z - dz)) / 2);
      const tilt: [number, number] | undefined = isPrint(shape)
        ? [-slope(0, 1), slope(1, 0)]
        : undefined;
      shown.push({ shape, x, y, z, ...(tilt && { tilt }) });
      if (open(day, progress, i)) shown.push({ shape: 'marker', x, y: y + MARKER_M, z });
    });
    if (!shown.length && !things) return;
    things ??= createHolidayThings(s.scene);
    things.set(shown);
  };

  const done = (index: number, answer: number | undefined): void => {
    const paid = solve(day, progress, index, answer);
    if (paid === null) return;
    if (paid) {
      s.economy?.earn(paid + bonus);
      ui.say(`Завдання дня виконано! +${paid + bonus} ₴`);
    } else if (day.goal && progress.done.length === day.steps.length)
      ui.say(`Тепер ідіть: ${day.goal.name} · ${where(day.steps.length)}`);
    else if (!complete(day, progress)) ui.say(`Далі — на карті (M) або за стрілкою.`);
    try {
      storage?.setItem(KEY, JSON.stringify(book));
    } catch {
      // Storage is full or forbidden: this visit still counts.
    }
    card.sync();
    next = 0;
  };

  return {
    card,
    pins: () =>
      (place() ?? []).map((spot, i) => ({
        x: spot.x,
        z: spot.z,
        label: all[i]!.name,
        done: progress.done.includes(i),
      })),
    frame() {
      const time = performance.now() / 1000;
      const playing = s.walk && !s.editor && !s.replays?.playing;
      if (ui.isOpen && !playing) ui.close();
      if (time < next) return;
      next = time + REDRAW_S;
      if (!place()) return;
      // The first frames are drawn under the loading screen.
      if (!greeted && playing && !document.getElementById('bell-loading')) {
        greeted = true;
        // Automated browsers measure the screen: they see the greeting only when they ask.
        if (s.params.date || !navigator.webdriver) ui.greet();
      }
      ui.track(playing && greeted ? line() : null);
      draw();
    },
    prompt(hint) {
      const at = nearest();
      if (at < 0) return;
      hint.textContent = `G — ${all[at]!.verb}`;
      hint.style.display = '';
      s.touchControls.setCanEnter(true);
    },
    toggle() {
      const at = nearest();
      if (at < 0 || s.keyboardOwned()) return false;
      const step = all[at]!;
      if (step.photo) ui.flash();
      ui.show(step, () => done(at, step.ask?.answer));
      return true;
    },
  };
}
