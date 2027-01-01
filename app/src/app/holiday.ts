// The day's quest in the running game: its things stand near the centre, are drawn when the camera
// is close, and answer to the action key. Progress is kept in this browser.
import { isTreeWalk, treeHint } from '../nature/field-guide';
import { treeWalk } from './tree-walk';
import { availableDay, today } from '../calendar/calendar';
import { pickSpots, roadPay, routeM, type PoolSpot, type Spot } from '../calendar/placement';
import { complete, open, parseBook, progressOf, solve, targets } from '../calendar/quest';
import POOL from '../calendar/spots.json';
import { formatDistanceKm } from '../drive/city-places';
import { isPrint } from '../render/holiday-prints';
import { seasonNow } from '../season/state';
import { createHolidayThings, type HolidayThings, type Placed } from '../render/holiday-mesh';
import { createCard, createHolidayUi, type Card, type QuestLine } from '../ui/holiday-ui';
import { wayArrow } from '../ui/way-arrow';
import type { Session } from './session';
import { AT_HOME } from './town';

const KEY = 'bell.calendar';
const DRAW_M = 160;
const REDRAW_S = 0.3;
/** Reach to the middle of a thing, m. */
const REACH_M = 1.8;
const MARKER_M = 3.4;

export interface Holiday {
  syncSeason(): void;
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
  const book = parseBook(storage?.getItem(KEY) ?? null);
  const started = Object.fromEntries(
    Object.entries(book)
      .filter(([, progress]) => progress.done.length > 0 || progress.paid)
      .map(([key, progress]) => [key, progress.template ?? key.slice(5)]),
  );
  // The quests stand at places of Okhtyrka.
  const now = AT_HOME ? today(new Date(), s.params.date, s.operations.quests, started) : null;
  const currentDay = () => availableDay(now, seasonNow.winter);
  const progress = now ? progressOf(book, now.key) : { done: [], paid: false };
  const trees =
    AT_HOME && s.params.pages && s.params.mode !== 'build' ? treeWalk(s, storage) : null;
  const botanical = !!trees && !!now && isTreeWalk(now.day.steps);
  let checkHints = 0;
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
    if (!now || !currentDay() || !start) return null;
    if (botanical) {
      const search = s.standingTrees;
      if (!search || performance.now() < checkHints) return spots;
      checkHints = performance.now() + 2000;
      const hints = now.day.steps.map(step => treeHint(search, step.shape));
      if (hints.every(p => p !== null)) {
        if (!spots) bonus = roadPay(routeM(start, hints, false));
        spots = hints;
      }
      return spots;
    }
    if (spots) return spots;
    const goal = !!now.day.goal;
    spots = pickSpots(now.key, start, POOL, now.day.steps.length, goal);
    bonus = roadPay(routeM(start, spots, goal));
    return spots;
  };
  const card = createCard(currentDay, {
    ...(trees && { album: trees.album }),
    progress: () => progress,
    reward: () => (now ? now.day.reward + (place() ? bonus : 0) : 0),
    where: i => (place() ? where(i) : ''),
  });
  if ((!now && !trees) || s.params.mode === 'build')
    return {
      syncSeason: () => card.sync(),
      frame() {},
      prompt() {},
      toggle: () => false,
      card,
      pins: () => [],
    };

  const day = now?.day ?? null;
  const all = day ? targets(day) : [];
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
    ui.dispose();
    things?.dispose();
  });

  const nearest = (): number => {
    const walker = s.walker;
    if (
      !day ||
      !currentDay() ||
      botanical ||
      !spots ||
      !walker ||
      !s.onFoot() ||
      walker.aloft() ||
      walker.riding()
    )
      return -1;
    const { x, z, grounded } = walker.get();
    if (!grounded) return -1;
    return spots.findIndex(
      (spot, i) => open(day, progress, i) && Math.hypot(spot.x - x, spot.z - z) < REACH_M,
    );
  };

  /** «📅 name · 2/5 · ↗ 120 м»: the way to the nearest open thing from where the camera looks. */
  const line = (): QuestLine | null => {
    if (!day) return null;
    if (complete(day, progress)) return { progress: 'Виконано ✓' };
    const head = { progress: `${progress.done.length}/${all.length}` };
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
    return { ...head, direction: wayArrow(eye, camera.getForwardRay().direction, at), area };
  };

  const draw = (): void => {
    const eye = s.scene.activeCamera?.globalPosition;
    const walker = s.walker;
    if (!day || !eye || !walker || !spots) return;
    const shown: Placed[] = [];
    spots.forEach(({ x, z }, i) => {
      if (Math.hypot(x - eye.x, z - eye.z) > DRAW_M) return;
      const step = all[i]!;
      if (botanical) {
        if (open(day, progress, i) && Math.hypot(x - eye.x, z - eye.z) > 7)
          shown.push({ shape: 'marker', x, y: walker.groundAt(x, z) + MARKER_M, z });
        return;
      }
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
    if (!day || !currentDay()) return;
    const paid = solve(day, progress, index, answer);
    if (paid === null) return;
    progress.template = day.day;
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
    syncSeason() {
      if (!day?.winterOnly) return;
      next = 0;
      if (!currentDay()) {
        ui.dismiss();
        things?.dispose();
        things = null;
      }
      card.sync();
    },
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
      if (at < 0 && !trees?.ready()) return;
      hint.textContent = at < 0 ? 'G — сфотографувати дерево' : `G — ${all[at]!.verb}`;
      hint.style.display = '';
      s.touchControls.setCanEnter(true, at < 0 ? 'photo' : 'enter');
    },
    toggle() {
      if (s.keyboardOwned()) return false;
      const at = nearest();
      if (at < 0)
        return (
          trees?.take(ui, id => {
            const i = all.findIndex(step => step.shape === id);
            if (botanical && day && open(day, progress, i)) done(i, all[i]!.ask?.answer);
            else card.sync();
          }) ?? false
        );
      const step = all[at]!;
      if (step.photo) ui.flash();
      ui.show(step, () => done(at, step.ask?.answer));
      return true;
    },
  };
}
