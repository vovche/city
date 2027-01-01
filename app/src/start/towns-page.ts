// «Міста» of the start screen: a page of the comic with a panel for every town. Towns down the road
// hang under the town they belong to, because they are the same world.
import '../ui/road-sign.css';
import './towns-page.css';
import { availableRoads, availableTowns, townHref } from '../app/town-choice';
import type { Town } from '../app/town';
import { publicUrl } from '../render/public-url';
import { element } from '../ui/dashboard/controls';
import { roadSign } from '../ui/road-sign';

const NEXT_KEYS = new Set(['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD']);
const PREVIOUS_KEYS = new Set(['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA']);

function panel(className: string, href: string, picture: string, label: HTMLElement) {
  const link = element('a', `towns__panel ${className}`);
  link.href = href;
  const image = element('img', 'towns__picture');
  image.src = publicUrl(picture);
  image.alt = '';
  image.draggable = false;
  const frame = element('span', 'towns__frame');
  frame.append(image);
  link.append(frame, label);
  return link;
}

/** Opens the page over the menu; `href` is the link of «Грати» with its options. */
export function createTownsPage(current: Town, href: string): void {
  const dialog = element('dialog', 'towns');
  dialog.id = 'start-towns-page';
  dialog.setAttribute('aria-label', 'Міста');
  const page = element('div', 'towns__page');
  for (const town of availableTowns()) {
    const column = element('section', 'towns__town');
    const sign = element('img', 'towns__sign');
    sign.src = publicUrl(town.sign);
    sign.alt = town.name;
    const main = panel('towns__panel--town', townHref(href, town), town.picture, sign);
    main.autofocus = town === current;
    column.append(main);
    const roads = availableRoads(town);
    if (roads.length) {
      const row = element('div', 'towns__roads');
      row.append(
        ...roads.map(road =>
          panel('towns__panel--road', townHref(href, town, road), road.picture, roadSign(road)),
        ),
      );
      column.append(element('div', 'towns__road'), row);
    }
    page.append(column);
  }
  const back = element('button', 'city-button towns__back', 'Назад');
  back.type = 'button';
  back.onclick = () => dialog.close();
  dialog.append(page, back);

  const stops = [...page.querySelectorAll<HTMLElement>('a'), back];
  for (const stop of stops)
    stop.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') stop.focus({ preventScroll: true });
    });
  dialog.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = NEXT_KEYS.has(event.code) ? 1 : PREVIOUS_KEYS.has(event.code) ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const at = stops.indexOf(document.activeElement as HTMLElement);
    stops[(at + step + stops.length) % stops.length]!.focus();
  });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
