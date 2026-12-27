// The panel of moves: one tap or one digit, and the player shows it.
import type { ClipName } from '../render/avatars/people-clips';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';

export interface Emote {
  icon: string;
  name: string;
  clip: ClipName;
  /** Goes on until the player walks off. */
  hold?: boolean;
}

/** The first ten have the digits 1…9 and 0. */
export const EMOTES: readonly Emote[] = [
  { icon: '👋', name: 'Привіт', clip: 'wave' },
  { icon: '🎉', name: 'Ура!', clip: 'cheer' },
  { icon: '👏', name: 'Плескати', clip: 'clap' },
  { icon: '🧘', name: 'Сісти', clip: 'sit', hold: true },
  { icon: '🕺', name: 'Чарльстон', clip: 'dance_charleston', hold: true },
  { icon: '🐔', name: 'Курчатко', clip: 'dance_chicken', hold: true },
  { icon: '💃', name: 'Сальса', clip: 'dance_salsa', hold: true },
  { icon: '🌙', name: 'Місячна хода', clip: 'dance_moonwalk', hold: true },
  { icon: '6️⃣', name: '67', clip: 'six_seven' },
  { icon: '👍', name: 'Клас', clip: 'thumbs_up' },
  { icon: '🌴', name: 'Ламбада', clip: 'dance_lambada', hold: true },
  { icon: '🤸', name: 'Зарядка', clip: 'jumping_jacks', hold: true },
  { icon: '🏋️', name: 'Присідати', clip: 'squat', hold: true },
  { icon: '✌️', name: 'Мир', clip: 'peace' },
  { icon: '🫡', name: 'Честь', clip: 'salute' },
  { icon: '🙇', name: 'Уклін', clip: 'bow' },
  { icon: '🫴', name: 'Йди сюди', clip: 'come_here' },
  { icon: '✋', name: 'Стоп', clip: 'stop' },
  { icon: '🤷', name: 'Не знаю', clip: 'shrug' },
  { icon: '🤦', name: 'Ой, леле', clip: 'facepalm' },
];
const DIGITS = 10;

export interface EmotesPanel {
  readonly isOpen: boolean;
  open(): void;
  close(): void;
  dispose(): void;
}

export interface EmotesPanelOptions {
  warning?(): ((clip: ClipName) => boolean) | null;
  onChoose(emote: Emote): void;
  onOpen(): void;
  onClose(): void;
}

export function createEmotesPanel(options: EmotesPanelOptions): EmotesPanel {
  const panel = document.createElement('div');
  panel.id = 'bell-emotes';
  panel.className = 'bell-emotes';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Рухи');
  panel.hidden = true;
  let leaveEscape: (() => void) | null = null;

  const close = (): void => {
    if (panel.hidden) return;
    panel.hidden = true;
    leaveEscape?.();
    leaveEscape = null;
    removeEventListener('keydown', onKeyDown);
    options.onClose();
  };
  const choose = (emote: Emote): void => {
    close();
    options.onChoose(emote);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1];
    if (digit === undefined || event.repeat) return;
    event.preventDefault();
    choose(EMOTES[(Number(digit) + DIGITS - 1) % DIGITS]!);
  };

  const head = document.createElement('div');
  head.className = 'bell-emotes__head';
  const title = document.createElement('span');
  title.textContent = 'Рухи';
  const shut = document.createElement('button');
  shut.type = 'button';
  shut.className = 'bell-emotes__close';
  shut.textContent = '✕';
  shut.setAttribute('aria-label', 'Закрити');
  shut.onclick = close;
  head.append(title, shut);
  const grid = document.createElement('div');
  grid.className = 'bell-emotes__grid';
  EMOTES.forEach((emote, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bell-emotes__item';
    button.dataset.emote = emote.clip;
    const icon = document.createElement('span');
    icon.className = 'bell-emotes__icon';
    icon.textContent = emote.icon;
    const name = document.createElement('span');
    name.textContent = emote.name;
    button.append(icon, name);
    if (i < DIGITS) {
      const key = document.createElement('kbd');
      key.textContent = String((i + 1) % DIGITS);
      button.append(key);
    }
    button.onclick = () => choose(emote);
    grid.append(button);
  });
  panel.append(head, grid);
  mountHud(panel, 'center');

  return {
    get isOpen() {
      return !panel.hidden;
    },
    open() {
      if (!panel.hidden) return;
      const warning = options.warning?.();
      title.textContent = warning ? 'Червоні жести — затримання ТЦК' : 'Рухи';
      head.classList.toggle('bell-emotes__head--warn', !!warning);
      EMOTES.forEach((emote, i) => {
        const button = grid.children[i]!;
        const risky = warning?.(emote.clip) ?? false;
        button.classList.toggle('bell-emotes__item--warn', risky);
        button.setAttribute('aria-label', risky ? emote.name + ' · затримання ТЦК' : emote.name);
      });
      panel.hidden = false;
      panel.scrollTop = 0;
      leaveEscape = pushEscapeLayer(close);
      addEventListener('keydown', onKeyDown);
      options.onOpen();
    },
    close,
    dispose() {
      close();
      unmountHud(panel);
    },
  };
}
