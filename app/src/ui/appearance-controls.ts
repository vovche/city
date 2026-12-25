// The choices of the appearance editor: tabs with rows of names and colours. Pure DOM.
import {
  APPEARANCE_PANTS,
  APPEARANCE_SHIRTS,
  APPEARANCE_SKINS,
} from '../render/avatars/appearance-palette';
import {
  LOOK_PRESETS,
  normalizeLook,
  randomLook,
  type PlayerLook,
} from '../render/avatars/player-look';
import {
  BACKS,
  GLASSES,
  HAIR_TONES,
  HAT_TONES,
  PLAYER_BODIES,
  PLAYER_BODY_KEYS,
} from '../render/avatars/player-wardrobe';

const NAMES: Record<string, string> = {
  youth: 'Юнак', girl13: 'Дівчина', boy: 'Хлопчик', girl: 'Дівчинка',
  tee: 'Футболка', hoodie: 'Худі', oversize: 'Оверсайз', longsleeve: 'Лонгслів',
  jacket: 'Куртка', shirt: 'Сорочка',
  jeans: 'Джинси', baggy: 'Широкі', cargo: 'Карго', sweatpants: 'Спортивні', shorts: 'Шорти',
  skirt: 'Спідниця', leggings: 'Легінси',
  sneakers: 'Кросівки', boots: 'Черевики', loafers: 'Туфлі', flats: 'Балетки',
  messy: 'Розтріпане', sidepart: 'Проділ', spiky: 'Їжачок', curly: 'Кучері', crop: 'Коротке',
  afro: 'Афро', long: 'Довге', ponytail: 'Хвіст', pigtails: 'Два хвостики', bob: 'Каре',
  wavy: 'Хвилі', bun: 'Гулька', none: 'Немає',
  cap: 'Кепка', beanie: 'Шапка', bucket: 'Панама', headphones: 'Навушники', catears: 'Котячі вушка',
  crown: 'Корона', sunhat: 'Капелюх',
  round: 'Круглі', square: 'Квадратні', aviator: 'Авіатори',
  backpack: 'Наплічник', catpack: 'Котик-рюкзак', cape: 'Плащ', wings: 'Крила',
}; // prettier-ignore
/** In the order of PRINTS. */
const PRINT_NAMES = [
  'Без малюнка', 'Зірка', 'Серце', 'Блискавка', 'Котик', 'Усмішка', '67', 'Смужки', 'Вишивка',
]; // prettier-ignore

type NameLane = 'body' | 'top' | 'bottom' | 'shoes' | 'hair' | 'hat' | 'glasses' | 'back';
type IndexLane = 'shirt' | 'pants' | 'skin' | 'hairTone' | 'hatTone' | 'print';

function button(text: string, pressed: boolean | null, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'bell-appearance__choice';
  element.textContent = text;
  if (pressed !== null) element.setAttribute('aria-pressed', String(pressed));
  element.addEventListener('click', onClick);
  return element;
}

function group(label: string, items: HTMLElement[]): HTMLElement {
  const element = document.createElement('div');
  element.className = 'bell-appearance__group';
  const caption = document.createElement('p');
  caption.className = 'bell-appearance__label';
  caption.textContent = label;
  const row = document.createElement('div');
  row.className = 'bell-appearance__row';
  row.append(...items);
  element.append(caption, row);
  return element;
}

export function createLookControls(
  initial: PlayerLook,
  onChange: (next: PlayerLook) => void,
): HTMLElement {
  const element = document.createElement('div');
  let look = initial;
  let tab = 0;

  const choose = (next: PlayerLook): void => {
    look = next;
    draw();
    onChange(look);
  };
  const names = (label: string, lane: NameLane, items: readonly string[]): HTMLElement =>
    group(
      label,
      items.map(item =>
        // Another body may not have the clothes: normalizing replaces what it lacks.
        button(NAMES[item] ?? item, look[lane] === item, () =>
          choose(normalizeLook({ ...look, [lane]: item })),
        ),
      ),
    );
  const colors = (label: string, lane: IndexLane, tones: readonly string[]): HTMLElement =>
    group(
      label,
      tones.map((tone, index) => {
        const swatch = button('', look[lane] === index, () => choose({ ...look, [lane]: index }));
        swatch.className = 'bell-appearance__swatch';
        swatch.style.background = tone;
        swatch.setAttribute('aria-label', `${label} ${index + 1}`);
        return swatch;
      }),
    );
  const presets = (): HTMLElement =>
    group('Готові образи', [
      ...LOOK_PRESETS.map(({ name, look: ready }) =>
        button(name, null, () => choose({ ...ready })),
      ),
      button('Випадково', null, () => choose(randomLook())),
    ]);

  const TABS: readonly [name: string, rows: () => HTMLElement[]][] = [
    [
      'Хто',
      () => [
        names('Герой', 'body', PLAYER_BODY_KEYS),
        colors('Шкіра', 'skin', APPEARANCE_SKINS),
        presets(),
      ],
    ],
    [
      'Одяг',
      () => {
        const { tops, bottoms, shoes } = PLAYER_BODIES[look.body];
        return [
          names('Верх', 'top', tops),
          colors('Колір верху', 'shirt', APPEARANCE_SHIRTS),
          group(
            'Малюнок',
            PRINT_NAMES.map((name, index) =>
              button(name, look.print === index, () => choose({ ...look, print: index })),
            ),
          ),
          names('Низ', 'bottom', bottoms),
          colors('Колір низу', 'pants', APPEARANCE_PANTS),
          names('Взуття', 'shoes', shoes),
        ];
      },
    ],
    [
      'Зачіска',
      () => [
        names('Зачіска', 'hair', PLAYER_BODIES[look.body].hairs),
        colors('Колір волосся', 'hairTone', HAIR_TONES),
      ],
    ],
    [
      'Речі',
      () => [
        names('На голову', 'hat', PLAYER_BODIES[look.body].hats),
        names('Окуляри', 'glasses', GLASSES),
        names('На спину', 'back', BACKS),
        colors('Колір речей', 'hatTone', HAT_TONES),
      ],
    ],
  ];

  function draw(): void {
    const tabs = document.createElement('div');
    tabs.className = 'bell-appearance__tabs';
    tabs.append(
      ...TABS.map(([name], index) =>
        button(name, tab === index, () => {
          tab = index;
          draw();
        }),
      ),
    );
    element.replaceChildren(tabs, ...TABS[tab]![1]());
  }
  draw();
  return element;
}
