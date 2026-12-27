// A detention in the running game, from the handcuffs to the door of the station. The stages and
// their times are in police/detention.ts; meanwhile no car, no fight and no travel.
import {
  beginDetention,
  resumeDetention,
  sentenceLeft,
  stepDetention,
  type Detention,
  type Phase,
} from '../police/detention';
import { stationDoor, type StationSite } from '../site/police/site';
import { createCustodyHud } from '../ui/custody-hud';
import { createInside, type Inside } from './custody-inside';
import { createCustodyScene, type CustodyScene, type EscortOfficer } from './custody-scene';
import type { Driving } from './driving';
import { tabStorage } from './restart';
import type { Session } from './session';
import { leaveSite } from './sites';
import { travelTo } from './travel';

/** What is still to serve, so that a reload does not end or break a detention. */
const KEY = 'bell.detention';
/** After a reload the town is drawn this long before the walls hide it: bodies take its light. */
const SETTLE_S = 5;
/** The stages that happen inside the station. */
const HOUSE: readonly Phase[] = ['desk', 'process', 'lead', 'cell', 'open'];

const CAPTIONS: Partial<Record<Phase, string>> = {
  cuff: 'Тебе затримано',
  escort: 'Конвой до патрульного авто',
  board: 'Посадка в авто',
  drive: 'Їдемо до відділку',
  unload: 'Біля відділку',
  walkIn: 'Прямуємо до входу',
  desk: 'Реєстрація у відділку',
  process: 'Оформлення',
  lead: 'До камери',
  open: 'Вихід через головні двері',
};

export interface Custody {
  active(): boolean;
  inCell(): boolean;
  phase(): Phase | null;
  leftS(): number;
  begin(officer?: EscortOfficer): boolean;
  update(dt: number): void;
  /** Lets the player go at once. */
  release(): void;
}

export function createCustody(s: Session, driving: () => Driving): Custody {
  let detention: Detention | null = null;
  let scene: CustodyScene | null = null;
  let inside: Inside | null = null;
  let saved = -1;
  let settledS = 0;
  const storage = tabStorage();
  let resume = s.params.mode === 'drive' ? Number(storage?.getItem(KEY) ?? 0) : 0;

  const inCell = (): boolean =>
    (detention?.phase === 'cell' || detention?.phase === 'open') && !!inside?.inside();
  const act = (what: 'sit' | 'lie' | 'eat'): void => {
    if (inCell()) inside![what]();
  };
  const skip = () => {
    if (detention?.phase === 'drive' && !s.keyboardOwned()) scene?.skipRide();
  };
  const hud = createCustodyHud({
    skip,
    sit: () => act('sit'),
    lie: () => act('lie'),
    eat: () => act('eat'),
    emotes: () => {
      inside?.rise();
      s.emotes?.toggle();
    },
  });
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || s.keyboardOwned()) return;
    if (event.code === 'KeyK' && detention?.phase === 'drive') {
      event.preventDefault();
      skip();
      return;
    }
    if (!inCell()) return;
    if (event.code === 'KeyZ') act('sit');
    else if (event.code === 'KeyX') act('lie');
    else if (event.code === 'KeyF') act('eat');
    else if (event.code === 'KeyE') inside!.rise();
  };
  // Before the emotes panel, which must find the player standing.
  addEventListener('keydown', onKeyDown, true);
  s.onDispose(() => {
    removeEventListener('keydown', onKeyDown, true);
    hud.dispose();
  });

  const remember = (): void => {
    if (!detention) return;
    const left = Math.ceil(sentenceLeft(detention));
    if (left === saved) return;
    saved = left;
    try {
      if (left > 0) storage?.setItem(KEY, String(left));
      else storage?.removeItem(KEY);
    } catch {
      // Without storage a reload ends the detention.
    }
  };

  /** Whatever the player was doing ends. */
  const takeOver = (): void => {
    leaveSite(s);
    s.stage?.skip();
    s.emotes?.stop();
    s.playerCamera.standUp();
    s.playerCamera.body.stop();
    if (s.driveActive) driving().eject();
    s.friends?.passenger?.leave();
    s.pedestrians?.calm();
    s.playerCamera.borrow('third');
    s.stage = { step: () => undefined, skip: () => undefined };
    s.station?.load();
    saved = -1;
  };

  /** The town's part ends and the player stands in the house; false while it is not built. */
  const enterHouse = (station: StationSite): boolean => {
    inside ??= createInside(s, {
      station,
      blink: hud.blink,
      feed: food => s.economy?.feed(food),
    });
    if (inside.inside()) return true;
    station.load();
    if (!station.loaded) return false;
    scene?.dispose();
    scene = null;
    hud.blink();
    const door = stationDoor();
    s.walker!.place(door.x, door.z, door.yaw);
    return inside.enter();
  };

  const release = (): void => {
    if (!detention && resume <= 0) return;
    resume = 0;
    detention = null;
    scene?.dispose();
    scene = null;
    s.stage = null;
    if (inside?.inside()) hud.blink();
    inside?.leave();
    inside = null;
    s.emotes?.stop();
    s.playerCamera.standUp();
    s.playerCamera.body.stop();
    s.playerCamera.body.cuff(false);
    s.playerCamera.borrow(null);
    // To the nearest free spot by the station door.
    void travelTo(s, stationDoor());
    hud.caption(null);
    hud.countdown(null);
    hud.dinner(false);
    try {
      storage?.removeItem(KEY);
    } catch {
      // Nothing was stored.
    }
  };

  const show = (): void => {
    if (!detention) return;
    const { phase } = detention;
    hud.caption(inside?.caption() ?? CAPTIONS[phase] ?? null, phase);
    hud.countdown(phase === 'cell' || phase === 'open' ? sentenceLeft(detention) : null);
    hud.dinner(inside?.dinner() ?? false);
  };

  return {
    // A detention that waits for the town after a reload counts too.
    active: () => detention !== null || resume > 0,
    inCell,
    phase: () => detention?.phase ?? null,
    leftS: () => (detention ? sentenceLeft(detention) : 0),
    begin(officer) {
      if (detention || resume > 0 || !s.walker || s.heliActive || s.editor || !s.walk) return false;
      takeOver();
      s.playerCamera.body.cuff(true);
      detention = beginDetention();
      scene = createCustodyScene(s, hud.blink, officer);
      remember();
      show();
      return true;
    },
    update(dt) {
      if (dt <= 0 || document.hidden || s.keyboardOwned('emotes')) return;
      if (resume > 0 && !detention) {
        const station = s.station;
        if (!station || !s.walker || !s.collision || !s.current || !s.pedestrians) return;
        if (settledS === 0) {
          takeOver();
          // The light round the station has to be there before the town is paused.
          const door = stationDoor();
          s.walker.place(door.x, door.z, door.yaw);
          s.snapToWalker();
          s.refreshStreaming();
        }
        settledS += dt;
        if (settledS < SETTLE_S || !enterHouse(station)) return;
        detention = resumeDetention(resume);
        resume = 0;
      }
      if (!detention) return;
      const { phase } = detention;
      // The start car may arrive late after a reload.
      if (s.driveActive) driving().eject();
      let finished: boolean;
      if (HOUSE.includes(phase)) {
        // A house that will not load lets the player go.
        if (!s.station || !enterHouse(s.station)) finished = false;
        else {
          // The player walks about only once the officers have nothing more to lead to.
          s.stage = phase === 'cell' || phase === 'open' ? null : s.stage;
          finished = inside!.step(phase, dt);
          if (phase === 'open') finished = inside!.walkedOut();
        }
      } else finished = scene?.step(phase, dt) ?? false;
      if (stepDetention(detention, dt, finished, scene?.available)) {
        const next: Phase = detention.phase;
        if (next === 'done') return release();
        if (!HOUSE.includes(next)) scene?.enter(next);
      }
      remember();
      show();
    },
    release,
  };
}
