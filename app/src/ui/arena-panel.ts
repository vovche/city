// The window of the arena: who fights, against whom and how hard, the keys, and after the bout what
// came of it.
import './arena.css';
import type { Skill } from '../fight/mind';
import { HEROES } from '../fight/roster';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';

/** The fighter who looks like the player; only for a grown-up body. */
export const ME = 'me';
export const ANYBODY = 'any';

export interface ArenaChoice {
  own: string;
  rival: string;
  skill: Skill;
}

export interface ArenaPanel {
  readonly isOpen: boolean;
  menu(state: { choice: ArenaChoice; me: boolean; obstacle: string | null; best: number }): void;
  result(state: {
    choice: ArenaChoice;
    won: boolean;
    score: string;
    rival: string;
    row: number;
    record: boolean;
  }): void;
  close(): void;
  dispose(): void;
}

export interface ArenaPanelOptions {
  touch(): boolean;
  onStart(choice: ArenaChoice): void;
  onOpen(): void;
  /** `starts`: a bout begins at once, nobody goes back to the town. */
  onClose(starts: boolean): void;
}

const SKILLS: readonly (readonly [Skill, string])[] = [
  ['easy', 'Легко'],
  ['medium', 'Як треба'],
  ['hard', 'Майстер'],
];
const KEYS: readonly (readonly [string, string])[] = [
  ['D', 'вперед, двічі — ривок'],
  ['A', 'назад і блок, двічі — відскок'],
  ['S', 'присісти, двічі — крок до камери'],
  ['W', 'крок убік, повз удар'],
  ['U I', 'ліва і права рука'],
  ['J K', 'ліва і права нога'],
  ['O', 'захват, і він же — вирватись'],
  ['Пробіл', 'блок; разом із S — нижній'],
];

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text = '',
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
};

export function createArenaPanel(options: ArenaPanelOptions): ArenaPanel {
  const panel = el('div', 'bell-arena-sheet');
  panel.id = 'bell-arena-sheet';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Арена героїв');
  panel.hidden = true;
  mountHud(panel, 'center');
  let leaveEscape: (() => void) | null = null;
  let choice: ArenaChoice = { own: HEROES[0]!.id, rival: ANYBODY, skill: 'easy' };

  const shutWith = (starts: boolean): void => {
    if (panel.hidden) return;
    panel.hidden = true;
    leaveEscape?.();
    leaveEscape = null;
    removeEventListener('keydown', onKeyDown);
    options.onClose(starts);
  };
  const close = (): void => shutWith(false);
  const go = (): void => {
    shutWith(true);
    options.onStart(choice);
  };
  /** Enter begins, whatever card was pressed last. */
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'Enter' || event.repeat) return;
    event.preventDefault();
    panel.querySelector<HTMLButtonElement>('.bell-arena-sheet__go:not(:disabled)')?.click();
  };
  const button = (text: string, click: () => void, cls = ''): HTMLButtonElement => {
    const node = el('button', cls, text);
    node.type = 'button';
    node.onclick = click;
    return node;
  };
  const show = (kind: 'menu' | 'result', heading: string, ...content: HTMLElement[]): void => {
    const head = el('div', 'bell-arena-sheet__head');
    const shut = button('✕', close);
    shut.setAttribute('aria-label', 'Закрити');
    head.append(el('h2', '', heading), shut);
    panel.replaceChildren(head, ...content);
    panel.scrollTop = 0;
    panel.dataset.kind = kind;
    if (!panel.hidden) return;
    panel.hidden = false;
    leaveEscape = pushEscapeLayer(close);
    addEventListener('keydown', onKeyDown);
    options.onOpen();
  };
  /** Buttons of which one is pressed. */
  const oneOf = <T extends string>(
    cls: string,
    items: readonly { id: T; node: HTMLButtonElement }[],
    now: T,
    pick: (id: T) => void,
  ): HTMLElement => {
    const row = el('div', cls);
    const mark = (id: T): void =>
      items.forEach(item => item.node.setAttribute('aria-pressed', String(item.id === id)));
    for (const { id, node } of items) {
      node.onclick = () => {
        pick(id);
        mark(id);
      };
      row.append(node);
    }
    mark(now);
    return row;
  };
  const card = (id: string, name: string, title: string, icon?: string) => {
    const node = button('', () => undefined, 'bell-arena-sheet__hero');
    node.title = title;
    if (icon) node.append(el('i', '', icon));
    else {
      const face = el('img');
      face.src = `/arena/${id}.webp`;
      face.alt = '';
      node.append(face);
    }
    node.append(el('span', '', name));
    return { id, node };
  };
  const cards = () => HEROES.map(({ id, name, style }) => card(id, name, style));

  return {
    get isOpen() {
      return !panel.hidden;
    },
    menu({ choice: last, me, obstacle, best }) {
      choice = { ...last };
      const style = el('p');
      const tell = (): void => {
        const hero = HEROES.find(({ id }) => id === choice.own);
        style.textContent = hero ? `${hero.name}: ${hero.style[0]!.toLowerCase()}${hero.style.slice(1)}.` : 'Твій герой, у своєму одязі.'; // prettier-ignore
      };
      const own = oneOf(
        'bell-arena-sheet__heroes',
        [...(me ? [card(ME, 'Я', 'Твій герой', '🙂')] : []), ...cards()],
        choice.own,
        id => {
          choice.own = id;
          tell();
        },
      );
      const rival = oneOf(
        'bell-arena-sheet__heroes',
        [card(ANYBODY, 'Хто вийде', 'Суперника вибере жереб', '🎲'), ...cards()],
        choice.rival,
        id => (choice.rival = id),
      );
      const skill = oneOf(
        'bell-arena-sheet__row',
        SKILLS.map(([id, name]) => ({ id, node: button(name, () => undefined) })),
        choice.skill,
        id => (choice.skill = id),
      );
      tell();
      const keys = el('div', 'bell-arena-sheet__keys');
      if (options.touch())
        keys.append(
          el('span', '', 'Ліва рука — на кружечку: вперед, назад, присісти, убік.'),
          el('span', '', '👊🥊 руки, 🦵🦶 ноги, 🛡️ блок, 🤼 захват.'),
        );
      else
        for (const [key, what] of KEYS) {
          const line = el('span');
          line.append(...key.split(' ').flatMap(k => [el('kbd', '', k), ' ']), what);
          keys.append(line);
        }
      const begin = button('На ринг!', go, 'bell-arena-sheet__go');
      begin.disabled = obstacle !== null;
      show(
        'menu',
        '🥊 Арена героїв',
        el('h3', '', 'Твій боєць'),
        own,
        style,
        el('h3', '', 'Суперник'),
        rival,
        skill,
        ...(best ? [el('p', '', `Найдовша серія перемог: ${best}.`)] : []),
        ...(obstacle ? [el('p', '', obstacle)] : []),
        begin,
        keys,
      );
    },
    result({ choice: last, won, score, rival, row, record }) {
      choice = { ...last };
      const again = button(won ? 'Наступний бій' : 'Реванш', go, 'bell-arena-sheet__go');
      const more = el('div', 'bell-arena-sheet__row');
      more.append(button('Повернутися в місто', close));
      show(
        'result',
        won ? `🏆 Перемога ${score}` : `Поразка ${score}`,
        el(
          'p',
          '',
          won
            ? `${rival} тисне тобі руку. ${row > 1 ? `Перемог поспіль: ${row}.` : 'Початок серії!'}`
            : `${rival} подає руку й чекає на реванш. Спробуй блок і підсічку.`,
        ),
        ...(record && row > 1 ? [el('p', '', '⭐ Це твоя найдовша серія!')] : []),
        again,
        more,
      );
    },
    close,
    dispose() {
      close();
      unmountHud(panel);
    },
  };
}
