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
  HAIR_TONES,
  HAT_TONES,
  ITEM_NAMES,
  PLAYER_BODIES,
  PLAYER_BODY_KEYS,
  type WardrobeLane,
} from '../render/avatars/player-wardrobe';
import { civilianLettering, type ArtSlot } from '../render/avatars/wardrobe-art';
import { characterAge, ADULT_YEARS, MAX_YEARS } from '../render/avatars/character-age';
import { artControls, colorField } from './appearance-art-controls';

const NAMES: Record<string, string> = {
  youth: 'Юнак', girl13: 'Дівчина', boy: 'Хлопчик', girl: 'Дівчинка', man: 'Чоловік', woman: 'Жінка',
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

type NameLane = 'body' | WardrobeLane;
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
  let artSlot: ArtSlot = 'top';
  let artNotice = '';

  const choose = (next: PlayerLook): void => {
    look = normalizeLook(next);
    draw();
    onChange(look);
  };
  const names = (label: string, lane: NameLane, items: readonly string[]): HTMLElement =>
    group(
      label,
      items.map(item =>
        // Another body may not have the clothes: normalizing replaces what it lacks.
        button(NAMES[item] ?? ITEM_NAMES[item] ?? item, look[lane] === item, () =>
          choose(normalizeLook({ ...look, [lane]: item })),
        ),
      ),
    );
  const colors = (label: string, lane: IndexLane, tones: readonly string[]): HTMLElement =>
    group(
      label,
      tones.map((tone, index) => {
        const key =
          lane === 'shirt'
            ? 'top'
            : lane === 'pants'
              ? 'bottom'
              : lane === 'hairTone'
                ? 'hair'
                : null;
        const swatch = button('', look[lane] === index && !(key && look.dyes?.[key]), () => {
          const dyes = { ...look.dyes };
          if (key) delete dyes[key];
          choose({ ...look, [lane]: index, dyes });
        });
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

  const dye = (label: string, lane: WardrobeLane, fallback: string): HTMLElement =>
    colorField(label, look.dyes?.[lane] ?? fallback, color =>
      choose({ ...look, dyes: { ...look.dyes, [lane]: color } }),
    );
  const lane = (label: string, key: WardrobeLane, defaultColor: string): HTMLElement[] => [
    names(label, key, PLAYER_BODIES[look.body].items[key]),
    ...(look[key] === 'none'
      ? []
      : [
          dye(
            key === 'glasses' ? 'Колір оправи' : `Колір · ${label.toLocaleLowerCase('uk')}`,
            key,
            defaultColor,
          ),
          colorField(
            key === 'glasses' ? 'Колір лінз' : `Деталі · ${label.toLocaleLowerCase('uk')}`,
            look.trims?.[key] ??
              (key === 'glasses' ? '#dfe8ee' : (look.dyes?.[key] ?? defaultColor)),
            color => choose({ ...look, trims: { ...look.trims, [key]: color } }),
          ),
        ]),
  ];
  const glassOpacity = (): HTMLElement => {
    const label = document.createElement('label');
    label.className = 'bell-appearance__field';
    const input = document.createElement('input');
    input.type = 'range';
    input.max = '100';
    input.value = String(look.glassOpacity ?? (look.trims?.glasses ? 80 : 14));
    input.addEventListener('change', () => choose({ ...look, glassOpacity: input.valueAsNumber }));
    label.append('Непрозорість лінз', input);
    return label;
  };

  const card = (): HTMLElement => {
    const age = characterAge(look);
    const title = 'Вік героя';
    const list = document.createElement('select');
    list.className = 'bell-appearance__choice';
    list.setAttribute('aria-label', title);
    for (let i = ADULT_YEARS; i <= MAX_YEARS; i++) {
      const item = document.createElement('option');
      item.value = item.textContent = String(i);
      item.selected = age === i;
      list.append(item);
    }
    list.addEventListener('change', () => choose({ ...look, age: Number(list.value) }));
    const note = document.createElement('span');
    note.textContent = 'Якщо ввімкнути ТЦК, з 26 років після перевірки почнеться ігрова служба.';
    return group(title, [list, note]);
  };
  const TABS: readonly [name: string, rows: () => HTMLElement[]][] = [
    [
      'Хто',
      () => [
        names('Герой', 'body', PLAYER_BODY_KEYS),
        ...(PLAYER_BODIES[look.body].adult ? [card()] : []),
        colors('Шкіра', 'skin', APPEARANCE_SKINS),
        presets(),
      ],
    ],
    [
      'Одяг',
      () => [
        ...lane('Верх', 'top', APPEARANCE_SHIRTS[look.shirt]!),
        colors('Палітра верху', 'shirt', APPEARANCE_SHIRTS),
        ...lane('Верхній одяг', 'outer', APPEARANCE_SHIRTS[look.shirt]!),
        ...lane('Низ', 'bottom', APPEARANCE_PANTS[look.pants]!),
        colors('Палітра низу', 'pants', APPEARANCE_PANTS),
        ...lane('Взуття', 'shoes', '#f2f0ea'),
        ...(look.shoes === 'none'
          ? []
          : [
              colorField('Підошва', look.shoeSole ?? '#f2f0ea', shoeSole =>
                choose({ ...look, shoeSole }),
              ),
              colorField('Шнурки', look.shoeLaces ?? '#f2f0ea', shoeLaces =>
                choose({ ...look, shoeLaces }),
              ),
            ]),
      ],
    ],
    [
      'Зачіска',
      () => [
        names('Зачіска', 'hair', PLAYER_BODIES[look.body].hairs),
        colors('Колір волосся', 'hairTone', HAIR_TONES),
        dye('Свій колір волосся', 'hair', HAIR_TONES[look.hairTone]!),
      ],
    ],
    [
      'Речі',
      () => [
        ...lane('На голову', 'hat', HAT_TONES[look.hatTone]!),
        ...lane('Окуляри', 'glasses', '#23262d'),
        ...(look.glasses === 'none' ? [] : [glassOpacity()]),
        ...lane('На спину', 'back', HAT_TONES[look.hatTone]!),
        ...lane('Сумка', 'bag', HAT_TONES[look.hatTone]!),
        ...lane('Рукавички', 'gloves', '#23262d'),
        ...lane('На шию', 'neck', HAT_TONES[look.hatTone]!),
        ...lane('Маска', 'mask', '#23262d'),
        colors('Спільна палітра речей', 'hatTone', HAT_TONES),
      ],
    ],
    [
      'Принти',
      () => [
        ...artControls(
          look,
          artSlot,
          next => {
            artSlot = next;
            artNotice = '';
            draw();
          },
          art => {
            artNotice = [art.frontText, art.backText].some(
              text => text.trim() && !civilianLettering(text),
            )
              ? 'Цей напис недоступний у цивільному гардеробі.'
              : '';
            choose({ ...look, art: { ...look.art, [artSlot]: art } });
          },
        ),
        group(
          'Малюнки City на верх',
          PRINT_NAMES.map((name, index) =>
            button(name, look.print === index, () => choose({ ...look, print: index })),
          ),
        ),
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
    if (TABS[tab]![0] === 'Принти' && artNotice) {
      const notice = document.createElement('p');
      notice.className = 'bell-appearance__label';
      notice.setAttribute('role', 'status');
      notice.textContent = artNotice;
      tabs.after(notice);
    }
  }
  draw();
  return element;
}
