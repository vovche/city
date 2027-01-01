import { loadLook, lookForRoom } from '../../render/avatars/player-look';
import { cleanNick, type RoomChoice } from '../../net/protocol';
import { parseRoomName, roomName, ROOM_NAME_COUNT } from '../../net/room-names';
import { createRoom, RoomLink } from '../../net/room-link';
import { isWinterMonth } from '../../season/state';
import { element } from '../dashboard/controls';
import { pushEscapeLayer } from '../escape';
import { loadPreferences } from '../preferences';
import { isMobileOrCoarse } from '../minimal-setting';
import { roomPanel } from './panel';
import type { Town } from '../../app/town';
import { availableTowns, townHref } from '../../app/town-choice';

/** `href` starts the game in `town`, the town of the menu; a room in another one leads there. */
export function lobby(href: string, town: Town) {
  if (document.querySelector('.room-dialog')) return;
  const dialog = element('dialog', 'room-dialog');
  const box = element('div', 'room-card');
  const back = element('button', 'city-button', 'Назад');
  const nick = element('input', '');
  nick.maxLength = 16;
  nick.value = roomName(Math.floor(Math.random() * ROOM_NAME_COUNT)).name.slice(0, 16);
  try {
    nick.value = localStorage.getItem('city.nick') || nick.value;
  } catch {}
  const field = (name: string, input: HTMLElement) => {
    const label = element('label', '', name);
    label.append(input);
    return label;
  };
  const name = element('input', '');
  name.placeholder = 'Зелений бобер';
  const code = element('input', '');
  code.inputMode = 'numeric';
  code.maxLength = 4;
  code.placeholder = '0000';
  const create = element('button', 'city-button city-button--on', 'Створити кімнату');
  const join = element('button', 'city-button', 'Увійти');
  const error = element('span', '');
  error.role = 'alert';
  const invite = /^#room=([a-z-]+)\.([\w-]{16,64})$/.exec(location.hash);
  const invited = invite && parseRoomName(invite[1]!);
  const choice = (options: Record<string, string>, value: string) => {
    const select = element('select', '');
    for (const [id, text] of Object.entries(options)) select.add(new Option(text, id));
    if (value in options) select.value = value;
    return select;
  };
  let saved = loadPreferences(null);
  try {
    saved = loadPreferences(localStorage);
  } catch {}
  const time = choice({ day: 'День', dusk: 'Вечір', night: 'Ніч' }, saved.time);
  const weather = choice(
    { clear: 'Ясно', rain: 'Опади', fog: 'Туман', random: 'Змінна' },
    saved.weather,
  );
  const season = choice(
    { summer: 'Літо', winter: 'Зима' },
    saved.season === 'auto'
      ? isWinterMonth(new Date().getMonth() + 1)
        ? 'winter'
        : 'summer'
      : saved.season,
  );
  const heading = 'Грати з друзями';
  const title = element('h2', '', heading);
  dialog.setAttribute('aria-label', heading);
  // Opening the on-screen keyboard would cover the room choices.
  const touch = isMobileOrCoarse();
  if (touch) {
    title.tabIndex = -1;
    title.autofocus = true;
  }
  box.append(title, field('Прізвисько', nick));
  if (invited) box.append(element('span', '', 'Запрошення · ' + invited.name), join);
  else {
    box.classList.add('room-setup');
    const settings = element('div', 'room-options');
    settings.append(field('Час', time), field('Погода', weather), field('Сезон', season));
    const entry = element('div', 'room-options');
    entry.append(field('Назва кімнати', name), field('Код', code));
    box.append(settings, create, entry, join);
  }
  box.append(error);
  dialog.append(box, back);
  document.body.append(dialog);
  let link: RoomLink | undefined;
  const enter = async (make: boolean) => {
    const player = cleanNick(nick.value);
    if (!player) {
      error.textContent = 'Введи прізвисько літерами або цифрами.';
      return;
    }
    const room = invited || parseRoomName(name.value);
    if (!make && (!room || (!invited && !/^\d{4}$/.test(code.value)))) {
      error.textContent = 'Перевір назву кімнати й чотири цифри коду.';
      return;
    }
    create.disabled = join.disabled = true;
    error.textContent = 'З’єднуємося…';
    try {
      const made = make
        ? await createRoom(
            {
              time: time.value,
              weather: weather.value,
              season: season.value,
            } as RoomChoice,
            town,
          )
        : null;
      if (!dialog.open) return;
      let look = loadLook(null);
      try {
        look = loadLook(localStorage);
      } catch {}
      const ticket = {
        nick: player,
        slug: made?.slug ?? room!.slug,
        look: lookForRoom(look),
        ...(made || invited ? { key: made?.key ?? invite![2] } : { code: code.value }),
      };
      // Name and code do not tell the town, and the server only says that the map is another one.
      const towns = [town, ...(made ? [] : availableTowns().filter(other => other !== town))];
      for (const place of towns) {
        link = new RoomLink(ticket, place);
        try {
          await link.connect();
          break;
        } catch (error) {
          if (!dialog.open) return;
          if (!(error instanceof Error && error.cause === 'map') || place === towns.at(-1))
            throw error;
        }
      }
      if (!dialog.open) return link!.close();
      const there = link!.town;
      try {
        localStorage.setItem('city.nick', player);
      } catch {}
      const play = element('button', 'city-button city-button--on', 'До міста');
      play.onclick = () => {
        link!.close(false);
        location.assign(
          (there === town ? href : townHref(href, there)) + '#play=' + link!.room.slug,
        );
      };
      box.classList.remove('room-setup');
      box.replaceChildren(roomPanel(link!, there), play);
      play.focus();
    } catch (e) {
      link?.close();
      error.textContent =
        e instanceof Error && /[а-яі]/i.test(e.message)
          ? e.message
          : 'Не вдалося підключитися. Спробуй ще раз.';
      create.disabled = join.disabled = false;
    }
  };
  create.onclick = () => enter(true);
  join.onclick = () => enter(false);
  back.onclick = () => dialog.close();
  const release = pushEscapeLayer(() => dialog.close(), true);
  dialog.onclose = () => {
    release();
    link?.close();
    dialog.remove();
    if (invite) history.replaceState(null, '', location.pathname + location.search);
  };
  dialog.showModal();
  if (!touch) nick.select();
}
