import './inspection-hud.css';
import { CHECK_S, DROPS, REACH_M, UNLOAD_S, type EncounterState } from '../inspection/encounter';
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
) {
  const near = metres < REACH_M;
  const distance = route(angle) + ' ' + Math.round(metres) + ' м';
  const unit = 'ТЦК';
  const pass = 'ЗСУ';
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
        title: kind === 'gate' ? 'Блокпост із поліцією' : 'Перевірка документів',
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
        title: 'Посвідчення героя',
        hint: age > 25 ? 'Після перевірки почнеться служба' : 'Перевірка документів',
        detail: years(age),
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
  button.append(key, 'Показати документи');
  button.addEventListener('pointerdown', event => event.stopPropagation());
  button.addEventListener('click', present);
  panel.append(badge, text, info, button);
  mountHud(panel, 'top-center');
  let last = '';
  return {
    display(
      s: EncounterState,
      kind: Encounter,
      age: number,
      metres: number,
      angle: number,
      driving: boolean,
      lane?: 'queue' | 'lifting',
    ) {
      const message = inspectionText(s, kind, age, metres, angle, driving, lane);
      if (!message) {
        if (!panel.hidden) panel.hidden = true;
        last = '';
        return;
      }
      const signature = s.phase + message.hint + message.detail + message.title;
      if (signature !== last) {
        last = signature;
        panel.dataset.phase = s.phase;
        panel.hidden = false;
        badge.textContent = message.label;
        title.textContent = message.title;
        hint.textContent = message.hint;
        info.textContent = message.detail;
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
