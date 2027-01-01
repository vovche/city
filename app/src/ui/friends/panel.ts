import './room.css';
import { MOST_PLAYERS } from '../../net/protocol';
import type { RoomLink } from '../../net/room-link';
import type { Town } from '../../app/town';
import { townSearch } from '../../app/town-choice';
import { element } from '../dashboard/controls';
import { isMobileOrCoarse } from '../minimal-setting';

/** The address names the town: the guest may have played in another one last. */
export const inviteUrl = (origin: string, town: Town, room: { slug: string; key: string }) =>
  `${origin}/drive${townSearch('', town)}#room=${room.slug}.${room.key}`;

export function roomPanel(link: RoomLink, town: Town) {
  const box = element('section', 'room-card');
  const title = element('strong', '');
  const canShare = isMobileOrCoarse() && typeof navigator.share === 'function';
  const copy = element(
    'button',
    'city-button',
    canShare ? 'Поділитися посиланням' : 'Скопіювати посилання',
  );
  const url = inviteUrl(location.origin, town, link.room);
  copy.onclick = async () => {
    if (canShare) {
      try {
        await navigator.share({ url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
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
