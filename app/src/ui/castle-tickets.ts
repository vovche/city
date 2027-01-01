import { price, type Ticket, type TicketKind } from '../game/castle-ticket';
import { isTextField, pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';
import './exam.css';
import './castle-tickets.css';

interface Office {
  request(): void;
  owns(on: boolean): void;
  ticket(): Ticket;
  buy(kind: TicketKind): string | null;
}

const TITLE = 'Старий замок · каса';
const OFFERS = [
  ['person', '🚶 Пішки', 'Відчиняє хвіртку в брамі'],
  ['vehicle', '🚗 На авто', 'Відчиняє всю браму, проїде й автобус; пішки теж можна'],
] as const;

export function createCastleTickets(office: Office) {
  const button = document.createElement('button');
  button.className = 'bell-exam__button bell-castle-ticket';
  button.textContent = '🎟 Квиток';
  button.title = 'Квиток до Старого замку (O)';
  button.hidden = true;
  button.onclick = () => {
    button.blur();
    office.request();
  };
  mountHud(button, 'top-left', { order: 7 });

  const panel = document.createElement('dialog');
  panel.className = 'bell-hud-panel bell-exam-sheet bell-castle-tickets';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', TITLE);
  panel.hidden = true;
  const head = document.createElement('div');
  head.className = 'bell-exam-sheet__head';
  head.textContent = TITLE;
  const shut = document.createElement('button');
  shut.className = 'bell-exam-sheet__close';
  shut.setAttribute('aria-label', 'Закрити');
  shut.textContent = '✕';
  head.append(shut);
  const body = document.createElement('div');
  body.className = 'bell-exam-sheet__body';
  const status = document.createElement('div');
  status.setAttribute('role', 'status');
  panel.append(head, body);
  mountHud(panel, 'center');

  let detach: (() => void) | undefined;
  function close() {
    if (panel.hidden) return;
    detach?.();
    panel.close();
    panel.hidden = true;
    office.owns(false);
  }
  shut.onclick = close;
  panel.oncancel = event => {
    event.preventDefault();
    close();
  };

  let shown: Ticket;
  const offers = OFFERS.map(([kind, name, note]) => {
    const choice = document.createElement('button');
    choice.className = 'bell-exam-sheet__answer';
    const label = document.createElement('strong');
    const detail = document.createElement('span');
    detail.textContent = note;
    choice.append(label, detail);
    body.append(choice);
    choice.onclick = () => {
      // Midnight can change the upgrade price while the window is open.
      if (shown !== office.ticket()) return refresh();
      const error = office.buy(kind);
      if (error === null) close();
      else {
        status.textContent = error;
        body.scrollTop = body.scrollHeight;
      }
    };
    return { choice, label, name, kind };
  });
  body.append(status);

  function refresh() {
    shown = office.ticket();
    status.textContent = '';
    for (const { choice, label, name, kind } of offers) {
      const due = price(shown, kind);
      choice.disabled = due === null;
      label.textContent = name + ' — ' + (due === null ? '✓ Є до кінця дня' : `${due} ₴`);
    }
    body.scrollTop = 0;
    (offers.find(o => !o.choice.disabled)?.choice ?? shut).focus();
  }

  const key = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isTextField(event.target)) return;
    if (panel.hidden) {
      if (event.code === 'KeyO' && !event.repeat) office.request();
      return;
    }
    const digit = /^(?:Digit|Numpad)([12])$/.exec(event.code);
    if (!digit && event.code !== 'KeyG' && event.code !== 'KeyO') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (digit) offers[Number(digit[1]) - 1]!.choice.click();
    else close();
  };
  addEventListener('keydown', key, true);

  return {
    show(visible: boolean) {
      if (button.hidden === visible) button.hidden = !visible;
      if (!panel.hidden && shown !== office.ticket()) refresh();
    },
    open() {
      if (!panel.hidden) return;
      document.exitPointerLock?.();
      office.owns(true);
      panel.hidden = false;
      panel.showModal();
      detach = pushEscapeLayer(close, true);
      refresh();
    },
    dispose() {
      close();
      removeEventListener('keydown', key, true);
      unmountHud(panel);
      unmountHud(button);
    },
  };
}
