import './room.css';
import { MOST_PLAYERS } from '../../net/protocol';
import type { RoomLink } from '../../net/room-link';
import { element } from '../dashboard/controls';

export function roomPanel(link: RoomLink) {
  const box = element('section', 'room-card');
  const title = element('strong', '');
  const copy = element('button', 'city-button', 'Скопіювати посилання');
  const url = location.origin + '/drive#room=' + link.room.slug + '.' + link.room.key;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      copy.textContent = 'Скопійовано';
    } catch {
      window.prompt('Скопіюй посилання', url);
    }
  };
  const status = element('span', '');
  const list = element('ol', '');
  const refresh = () => {
    title.textContent = link.room.name + ' · Код ' + link.room.code;
    status.textContent = link.status || 'Гравці · ' + link.players.size + '/' + MOST_PLAYERS;
    list.replaceChildren(
      ...[...link.players.values()]
        .sort((a, b) => a.id - b.id)
        .map(p =>
          element(
            'li',
            '',
            p.nick +
              (p.id === link.you ? ' (ти)' : '') +
              (p.lost ? ' — немає зв’язку' : p.away ? ' — відійшов' : ''),
          ),
        ),
    );
  };
  box.append(
    title,
    copy,
    status,
    list,
    element(
      'small',
      '',
      'Машини спільні — можна сісти пасажиром (G). Поліція у кожного своя. Друзі можуть проїжджати один крізь одного.',
    ),
  );
  link.change = refresh;
  refresh();
  return box;
}
