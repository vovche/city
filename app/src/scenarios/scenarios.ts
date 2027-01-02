// The scenarios of the game: the list the player switches in the menu. One entry here is all the
// menu, the saved choices and the session need (docs/scenarios.md).
import { TOWN } from '../app/town';
import type { OrderKind } from '../game/orders';

// The server reads preferences too. Even a type import of Session pulls in the browser UI.
interface ScenarioControls {
  cancelInspection: (() => void) | null;
  orders: { cancel(kind: OrderKind): void } | null;
  exam: { cancel(): void } | null;
  kicks: { cancel(): void } | null;
  arena: { cancel(): void } | null;
  race: { cancel(): void } | null;
}

interface ScenarioEntry {
  /** Also the key of the saved choice: never rename or reuse one. */
  id: string;
  title: string;
  /** One or two short sentences a child understands. */
  description: string;
  /** Whether it is on until the player chooses. */
  on: boolean;
  /** Works only together with this scenario. */
  needs?: string;
  /** The only town where it happens; the menu of another one does not show it. */
  town?: string;
  /** Ends what is under way; the scenario itself starts nothing new while it is off. */
  stop?(s: ScenarioControls): void;
}

export const SCENARIOS = [
  {
    id: 'police',
    title: 'Поліція',
    description: 'Патруль ловить порушників: зірки розшуку, шипи на дорозі, камера й погоня ЗСУ.',
    on: true,
    // law.ts and police-spikes.ts watch the switch: the chase ends, a detained player goes free.
  },
  {
    id: 'tck',
    title: 'ТЦК',
    description:
      'Лише разом із поліцією. Перевірки, служба й затримання за жести. За втечу — погоня й вогонь.',
    on: false,
    needs: 'police',
    stop(s) {
      s.cancelInspection?.();
    },
  },
  {
    id: 'fairChase',
    title: 'Чесна погоня',
    description:
      'Лише разом із поліцією. Патруль чекає біля дверей до 20 с, а справа втікача лишається відкрита.',
    on: true,
    needs: 'police',
    // law.ts watches the switch: the wait ends and the case is closed.
  },
  {
    id: 'communityWork',
    title: 'Виправні роботи',
    description:
      'Лише разом із поліцією. Замість камери — сортувати сміття, довбати каміння або штраф.',
    on: true,
    needs: 'police',
    // custody.ts watches the switch: whoever is in the yard serves the rest in the cell.
  },
  {
    id: 'taxi',
    title: 'Таксі',
    description: 'Підвозьте людей на авто й заробляйте. Від ям і ударів чайові тануть.',
    on: true,
    stop(s) {
      s.orders?.cancel('taxi');
    },
  },
  {
    id: 'tourist',
    title: 'Англомовний пасажир',
    description:
      'Турист у таксі каже англійською, куди йому треба. Зрозумій його й не переплутай ціну!',
    on: true,
    needs: 'taxi',
    stop(s) {
      s.orders?.cancel('tourist');
    },
  },
  {
    id: 'courier',
    title: 'Кур’єр',
    description: 'Возіть їжу на авто від автоматів до людей. Не трусіть, бо розіллється!',
    on: true,
    stop(s) {
      s.orders?.cancel('courier');
    },
  },
  {
    id: 'drivingSchool',
    title: 'Автошкола',
    description:
      'Іспит за кермом: три світлофори, кілька запитань і оцінка від 1 до 12. Починає кнопка 🚦.',
    on: true,
    stop(s) {
      s.exam?.cancel();
    },
  },
  {
    id: 'stadiumKicks',
    title: 'П’ять ударів',
    description:
      'На стадіоні «Нафтовик» лежить м’яч. П’ять ударів по воротах, за гол у мішень 3 очки. Взимку там хокей.',
    on: true,
    stop(s) {
      s.kicks?.cancel();
    },
  },
  {
    id: 'arena',
    title: 'Арена героїв',
    description: 'Ринг на острівці кільця в центрі. Обери бійця й виходь на бій до двох перемог.',
    on: true,
    town: 'okhtyrka',
    stop(s) {
      s.arena?.cancel();
    },
  },
  {
    id: 'airRace',
    title: 'Гонка під мостом',
    description:
      'Дельтаплани над Смотричем: пролетіти під «Стрімкою ланню» швидше за трьох суперників. Кнопка 🪂.',
    on: true,
    town: 'kamianets',
    stop(s) {
      s.race?.cancel();
    },
  },
  {
    id: 'hunger',
    title: 'Голод',
    description: 'Герой хоче їсти. Купуйте їжу в автоматах, бо без неї він слабшає.',
    on: true,
  },
  {
    id: 'stunts',
    title: 'Трюки й турбо (аркада)',
    description: 'Заноси, стрибки й проїзд упритул заряджають турбо.',
    on: false,
  },
] as const satisfies readonly ScenarioEntry[];

export type ScenarioId = (typeof SCENARIOS)[number]['id'];
export type ScenarioChoices = Record<ScenarioId, boolean>;
export type Scenario = ScenarioEntry & { id: ScenarioId; needs?: ScenarioId };

const LIST: readonly Scenario[] = SCENARIOS;

/** What the menu of this town shows. */
export const scenariosOf = (town: string = TOWN.id): readonly Scenario[] =>
  LIST.filter(item => !item.town || item.town === town);

export function eachScenario<T>(value: (scenario: Scenario) => T): Record<ScenarioId, T> {
  return Object.fromEntries(LIST.map(item => [item.id, value(item)])) as Record<ScenarioId, T>;
}

export const DEFAULT_SCENARIOS: Readonly<ScenarioChoices> = eachScenario(item => item.on);

/** What really runs: a scenario waits while the one it needs is off. */
export const runningScenarios = (chosen: ScenarioChoices): ScenarioChoices =>
  eachScenario(({ id, needs }) => chosen[id] && (!needs || chosen[needs]));

/** Puts the choices into the running game and ends whatever has just been switched off. */
export function applyScenarios(
  s: ScenarioControls & { scenarios: ScenarioChoices },
  chosen: ScenarioChoices,
): void {
  const before = s.scenarios;
  s.scenarios = runningScenarios(chosen);
  for (const { id, stop } of LIST) if (before[id] && !s.scenarios[id]) stop?.(s);
}
