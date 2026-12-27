import './inspection-hud.css';
import { DANGER_S, DOCUMENT_S, RETURN_S, type Notice } from '../inspection/demand';
import { CHECK_S, DROPS, REACH_M, UNLOAD_S, type EncounterState } from '../inspection/encounter';
import { charge, type intake, RESULT_S } from '../inspection/intake';
import type { Encounter } from '../inspection/roadside';
import { mountHud, unmountHud } from './hud-regions';

const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'] as const;
const route = (angle: number) => ARROWS[(Math.round((angle * 4) / Math.PI) + 8) % 8]!;
export function years(age: number) {
  const n = age % 10;
  return (
    age +
    ' ' +
    (age % 100 >= 11 && age % 100 <= 14
      ? 'років'
      : n === 1
        ? 'рік'
        : n >= 2 && n <= 4
          ? 'роки'
          : 'років')
  );
}

export function inspectionText(
  s: EncounterState,
  kind: Encounter,
  age: number,
  metres: number,
  angle: number,
  driving: boolean,
  lane?: 'queue' | 'lifting',
  notice?: Notice | null,
) {
  const near = metres < REACH_M;
  const distance = route(angle) + ' ' + Math.round(metres) + ' м';
  const unit = 'ТЦК';
  const pass = 'ЗСУ';
  if (notice?.kind === 'return')
    return {
      label: unit,
      title: 'Повернись до перевірки',
      hint: 'Втеча — погоня й вогонь · ★★',
      detail: Math.ceil(notice.seconds) + ' с',
      ratio: notice.seconds / RETURN_S,
    };
  switch (s.phase) {
    case 'waiting':
      if (lane === 'queue')
        return {
          label: unit,
          title: 'Черга на блокпості',
          hint: 'Зачекай, поки пропустять авто',
          detail: distance,
        };
      return {
        label: unit,
        title:
          notice?.kind === 'stop'
            ? 'Зупинись · За втечу ★★'
            : kind === 'gate'
              ? 'Блокпост із поліцією'
              : 'Перевірка документів',
        hint: driving
          ? kind === 'gate'
            ? 'Зупинись перед шлагбаумом'
            : 'Зупинись біля бусіка'
          : 'Підійди до службовця',
        detail: distance,
      };
    case 'approach':
      return { label: unit, title: 'Службовець підходить', hint: 'Зачекай на місці', detail: '' };
    case 'card':
      return {
        label: unit,
        title: (age > 25 ? 'Служба · ' : 'Посвідчення · ') + years(age),
        hint:
          notice && notice.seconds <= DANGER_S
            ? 'Відмова — погоня й вогонь · ★★'
            : age > 25
              ? 'Після перевірки почнеться служба'
              : 'Покажи документи до кінця відліку',
        detail: notice ? Math.ceil(notice.seconds) + ' с' : '',
        ratio: notice ? notice.seconds / DOCUMENT_S : 0,
      };
    case 'checking':
      return {
        label: unit,
        title: 'Перевіряють документи',
        hint: 'Зачекай на місці',
        detail: years(s.age),
        ratio: s.elapsed / CHECK_S,
      };
    case 'cleared':
      return {
        label: unit,
        title: 'Документи в порядку',
        hint:
          lane === 'lifting' ? 'Зачекай на зелений сигнал' : driving ? 'Можна їхати' : 'Можна йти',
        detail: '✓',
      };
    case 'enlisted':
      return {
        label: pass,
        title: 'Тебе зараховано до ЗСУ',
        hint: lane === 'lifting' ? 'Зачекай на зелений сигнал' : 'Завдання — доставити три аптечки',
        detail: '',
      };
    case 'duty':
      return {
        label: pass,
        title: 'Доставка аптечок · ' + s.delivered + '/' + DROPS,
        hint: !s.drop
          ? 'Очікуй на місці'
          : s.stopped
            ? 'Передаю аптечку…'
            : near
              ? 'Зупинись біля ящика'
              : 'Рухайся за стрілкою до ящика',
        detail: s.drop ? distance : '',
        ratio: (s.delivered + s.stopped / UNLOAD_S) / DROPS,
      };
    case 'released':
      return {
        label: pass,
        title: s.delivered === DROPS ? 'Усі аптечки доставлено' : 'Зміну завершено',
        hint: 'Службу завершено · Вільна гра',
        detail: s.delivered + '/' + DROPS,
      };
    case 'away':
      return null;
  }
}

type Intake = ReturnType<typeof intake>['state'];
export function intakeText(s: Intake, cash: number) {
  switch (s.phase) {
    case 'caught':
      return ['Затримання за насмішку', 'Службовець викликає супровід'];
    case 'escort':
      return ['Супровід до бусіка', 'Доправлення до ТЦК та СП'];
    case 'board':
      return ['Посадка в бусік', 'Затримання · ТЦК та СП'];
    case 'journey':
      return ['Дорогою до ТЦК та СП', 'Після прибуття складуть протокол'];
    case 'statement':
      return ['Складають протокол', 'Приймальня ТЦК та СП · Затримання'];
    case 'call':
      return ['Викликали поліцію', 'Чекай на рішення у приймальні'];
    case 'decision':
      return s.decision === 'draft'
        ? ['Примусовий призов', 'Порушення закону у грі · Почнеться служба']
        : ['Штраф · ' + charge(cash) + ' ₴', 'Поліція прибула · Тебе відпускають'];
    case 'left':
      return ['', ''];
  }
}

export function createInspectionHud(present: () => void) {
  const panel = document.createElement('section');
  panel.className = 'bell-inspection';
  panel.hidden = true;
  const badge = document.createElement('span');
  const text = document.createElement('div');
  const title = document.createElement('strong');
  title.setAttribute('role', 'status');
  const hint = document.createElement('span');
  const info = document.createElement('b');
  text.append(title, hint);
  const button = document.createElement('button');
  button.type = 'button';
  const key = document.createElement('kbd');
  key.textContent = 'K';
  const action = document.createTextNode('Показати документи');
  button.append(key, action);
  button.addEventListener('pointerdown', event => event.stopPropagation());
  button.addEventListener('click', present);
  panel.append(badge, text, info, button);
  mountHud(panel, 'top-center');
  let last = '';
  return {
    detention(s: Intake, cash: number) {
      const [heading, body] = intakeText(s, cash);
      const closing = s.phase === 'decision';
      const seconds = closing ? Math.ceil(RESULT_S - s.elapsed) + ' с' : '';
      const signature = s.phase + seconds + heading;
      if (last === signature) return;
      last = signature;
      panel.hidden = false;
      panel.dataset.phase = s.phase;
      panel.classList.toggle(
        'bell-inspection--alert',
        s.phase === 'caught' || s.decision === 'draft',
      );
      badge.textContent = 'ТЦК';
      title.textContent = heading!;
      hint.textContent = body!;
      info.textContent = seconds;
      action.nodeValue = s.decision === 'draft' ? 'До завдання' : 'Повернутися на вулицю';
      button.hidden = !closing;
      panel.style.setProperty(
        '--done',
        closing ? Math.max(0, 100 - (100 * s.elapsed) / RESULT_S) + '%' : '0%',
      );
    },
    display(
      s: EncounterState,
      kind: Encounter,
      age: number,
      metres: number,
      angle: number,
      driving: boolean,
      lane?: 'queue' | 'lifting',
      notice?: Notice | null,
    ) {
      const message = inspectionText(s, kind, age, metres, angle, driving, lane, notice);
      if (!message) {
        if (!panel.hidden) panel.hidden = true;
        last = '';
        return;
      }
      const signature = s.phase + message.hint + message.detail + message.title;
      if (signature !== last) {
        last = signature;
        panel.dataset.phase = s.phase;
        panel.classList.toggle(
          'bell-inspection--alert',
          !!notice && notice.kind !== 'stop' && notice.seconds <= DANGER_S,
        );
        panel.hidden = false;
        badge.textContent = message.label;
        title.textContent = message.title;
        hint.textContent = message.hint;
        info.textContent = message.detail;
        action.nodeValue = 'Показати документи';
        button.hidden = s.phase !== 'card';
      }
      const v = Math.floor(100 * (message.ratio ?? 0)) + '%';
      if (panel.style.getPropertyValue('--done') !== v) panel.style.setProperty('--done', v);
    },
    hide() {
      panel.hidden = true;
      last = '';
    },
    dispose() {
      unmountHud(panel);
    },
  };
}
