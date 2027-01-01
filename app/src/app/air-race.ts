// The race under the Strimka Lan bridge in the running game: F or the 🪂 button invites, the player
// stands on the cliff with the glider, and the clock goes from the first step of the run. The rules
// and the rivals are in game/air-race.ts, the flight itself in glider-play.ts.
import { tone } from '../audio/synth';
import { lanPlace } from '../drive/strimka-lan';
import {
  createRace,
  FINISH_WEST_M,
  flyRace,
  GATES,
  nextGate,
  placeNow,
  placeOf,
  poseAt,
  RINGS,
  ringsTaken,
  RIVALS,
  rivalFlight,
  seconds,
  totalS,
  type Flight,
  type Flyer,
  type Race,
  type RaceNews,
} from '../game/air-race';
import { createRaceThings, type RaceThings } from '../render/race-things';
import { isTextField } from '../ui/escape';
import { createTaskHud } from '../ui/exam-hud';
import { createRacePanel } from '../ui/race-panel';
import type { Waypoint } from '../ui/waypoint';
import type { Session } from './session';

const KEY = 'bell.air-race';
const BUTTON = { id: 'bell-race', icon: '🪂', word: 'Гонка', name: 'Гонка під мостом', key: 'F' };
/** From the landing to the window, s: time to see where one stands. */
const LOOK_ROUND_S = 1.1;
/** The run has begun, m/s. */
const RUNNING_MPS = 0.3;
const LABELS = { ring: 'Кільце', bridge: 'Під міст!', finish: 'Фініш' } as const;

export interface Landing {
  crash: boolean;
  wet: boolean;
}

export interface AirRace {
  /** Once a frame of the game being played. */
  update(dt: number): void;
  /** The glider has come down (glider-play.ts). */
  landed(landing: Landing): void;
  /** Where to fly now; null outside the race. */
  target(): Waypoint | null;
  active(): boolean;
  /** The scenario is switched off: the race ends, the glider stays. */
  cancel(): void;
}

interface Heat {
  race: Race;
  /** Time of the flight when the run began, s; null before it. */
  from: number | null;
  was: Flyer | null;
  landing: Landing | null;
  sinceS: number;
  last: Flyer;
}

function loadBest(storage: Storage | null): number | null {
  try {
    const { best } = JSON.parse(storage?.getItem(KEY) ?? '{}');
    return Number.isFinite(best) && best > 0 ? best : null;
  } catch {
    return null;
  }
}

export function createAirRace(s: Session, storage: Storage | null): AirRace {
  let best = loadBest(storage);
  let heat: Heat | null = null;
  let things: RaceThings | null = null;
  let flights: readonly Flight[] | null = null;

  const chime = (...notes: number[]): void =>
    void s.audio.play({ sound: 'race', gain: 0.25 }, voice =>
      notes.forEach((hz, i) =>
        tone(voice, {
          type: 'triangle',
          fromHz: hz,
          toHz: hz,
          seconds: 0.14,
          gain: 0.5,
          at: i / 9,
        }),
      ),
    );

  const finish = (line?: string): void => {
    heat = null;
    things?.hide();
    panel.close();
    hud.show(null);
    if (line) hud.say(line);
  };

  /** On the rope of the bungee jump (bungee-play.ts). */
  const tied = (): boolean => s.bungee?.busy() === true;

  /** Why there can be no race now. */
  const obstacle = (): string | null =>
    !s.onFoot() || s.stage || s.impacts.kind() || tied()
      ? 'На старт беруть тих, хто стоїть на ногах.'
      : null;

  const start = (): void => {
    if (obstacle() || !s.scenarios.airRace) return;
    finish();
    if (!s.glider?.board()) return hud.say('Скеля ще не готова. Спробуй за мить.');
    flights ??= RIVALS.map(rivalFlight);
    const { x, y, z } = s.glider.flight()!;
    heat = {
      race: createRace(),
      from: null,
      was: null,
      landing: null,
      sinceS: 0,
      last: { x, y, z },
    };
    hud.say('Розбіжись уперед, до краю скелі. Час піде з першого кроку!');
  };

  const menu = (): void => panel.menu({ best, obstacle: obstacle(), running: heat !== null });
  const free = (): boolean => s.onFoot() && !s.walker?.riding() && !tied();
  const toggle = (): void => {
    if (panel.isOpen) return panel.close();
    if (!s.scenarios.airRace || s.editor || s.keyboardOwned()) return;
    if (heat?.landing || (!heat && !free())) return;
    menu();
  };
  const hud = createTaskHud(BUTTON, () => toggle());
  const panel = createRacePanel({
    touch: () => document.body.classList.contains('bell--touch'),
    onStart: start,
    onQuit: () => finish(),
    onOpen: () => s.setKeyboardOwner('race', true),
    onClose: () => s.setKeyboardOwner('race', false),
  });
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyF' || event.repeat || isTextField(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    toggle();
  };
  addEventListener('keydown', onKeyDown);
  s.onDispose(() => {
    removeEventListener('keydown', onKeyDown);
    things?.dispose();
    panel.dispose();
    hud.dispose();
  });

  const tell = (news: RaceNews, race: Race): void => {
    if (news === 'ring') {
      chime(784, 1047);
      hud.say(`Кільце ${ringsTaken(race)} з ${RINGS}!`);
    } else if (news === 'under') {
      chime(659, 880, 1175);
      hud.say('Під мостом! Лань навіть не кліпнула.');
    } else if (news === 'over') {
      chime(262);
      hud.say('Понад мостом не рахується, там їздять машини. Розвернись або почни спочатку.', true);
    } else if (news === 'beside') {
      chime(262);
      hud.say('Це збоку. Треба між похилими опорами. Розвернись або почни спочатку.', true);
    } else if (news === 'void') {
      chime(262);
      hud.say('Фініш, але без моста. Сідай, і спробуємо ще раз.', true);
    } else {
      chime(659, 880, 1175, 1319);
      hud.say(`Фініш: ${seconds(totalS(race))}! Тепер сідай. Біля землі гальмуй.`);
    }
  };

  const settle = ({ race, last }: Heat, { crash, wet }: Landing): void => {
    heat = null;
    things?.hide();
    hud.show(null);
    if (race.end === 'done') {
      const timeS = totalS(race);
      const record = best === null || timeS < best;
      if (record) {
        best = timeS;
        try {
          storage?.setItem(KEY, JSON.stringify({ best }));
        } catch {
          // Storage is full or forbidden: the record lives until the page is closed.
        }
      }
      const rows = RIVALS.map(({ name }, i) => ({ name, timeS: flights![i]!.finishS }));
      return panel.result({
        place: placeOf(timeS, flights!),
        rows: [{ name: 'Ти', timeS, me: true }, ...rows].sort((a, b) => a.timeS - b.timeS),
        missed: RINGS - ringsTaken(race),
        record,
        best: best!,
      });
    }
    if (race.end === 'void')
      return panel.failed('Не зараховано', 'Міст лишився осторонь, а гонка саме під мостом.');
    const left = Math.round(FINISH_WEST_M - lanPlace(last.x, last.z).west);
    if (crash)
      return panel.failed(
        'Зачепився!',
        'Запасний парашут спрацював, ти цілий. Крилу потрібен скотч.',
      );
    panel.failed(
      'Не дотягнув',
      wet
        ? `Смотрич мокрий, перевірено. До фінішу лишалось ${left} м.`
        : `Земля скінчила гонку раніше: до фінішу лишалось ${left} м. Менше пірнай або покружляй у жовтому стовпі.`,
    );
  };

  return {
    active: () => heat !== null,
    cancel() {
      if (heat) finish('Гонку вимкнено. Дельтаплан лишається.');
      else panel.close();
    },
    landed(landing) {
      if (!heat) return;
      heat.landing = landing;
      heat.sinceS = 0;
    },
    target() {
      if (!heat || heat.landing || heat.race.end) return null;
      const { x, z, kind } = GATES[nextGate(heat.race, heat.last)]!;
      return { x, z, label: LABELS[kind] };
    },
    update(dt) {
      const idle = s.scenarios.airRace && free();
      hud.setVisible(s.walk && !s.editor && (heat !== null || idle));
      if (!heat) return;
      const now = heat;
      const { race } = now;
      if (now.landing) {
        now.sinceS += dt;
        if (now.sinceS < LOOK_ROUND_S || s.keyboardOwned() || s.impacts.kind()) return;
        return settle(now, now.landing);
      }
      const flight = s.glider?.flight();
      // Put down, knocked down or carried off by the map.
      if (!flight) return finish('Гонку зупинено: дельтаплан на землі.');
      const { x, y, z } = flight;
      const clock = s.glider!.clock();
      if (now.from === null && flight.speed > RUNNING_MPS) {
        now.from = clock;
        chime(880);
      }
      const at: Flyer = { x, y, z };
      const sinceS = now.from === null ? 0 : clock - now.from;
      if (now.from !== null) {
        const step = sinceS - race.timeS;
        if (step > 0) for (const news of flyRace(race, now.was ?? at, at, step)) tell(news, race);
      }
      now.was = at;
      now.last = at;
      things ??= createRaceThings(s.scene);
      things.show(
        race.passed,
        nextGate(race, at),
        flights!.map((track, i) => {
          const pose = poseAt(track, sinceS);
          if (!pose || sinceS >= RIVALS[i]!.runS) return pose;
          return { ...pose, y: s.walker?.groundAt(pose.x, pose.z) ?? pose.y };
        }),
      );
      if (race.end) return hud.show(`🏁 ${seconds(totalS(race))}`);
      const place = placeNow(at, sinceS, flights!);
      hud.show(`${seconds(race.timeS)} · ${place} місце · ⭕ ${ringsTaken(race)}/${RINGS}`);
    },
  };
}
