// «Україна» of the map: the country with the towns of the game. Another town is another page, so its
// «Поїхати» is a link; the towns on the road of Okhtyrka start at its exit to them.
import './road-sign.css';
import './town-map.css';
import { availableRoads, availableTowns, townHref } from '../app/town-choice';
import { OKHTYRKA, TOWN, type RoadTown, type Town } from '../app/town';
import { publicUrl } from '../render/public-url';
import { element } from './dashboard/controls';
import { roadSign } from './road-sign';
import { cities, country } from './ukraine-map';
import outline from './ukraine-outline.json';

const KM = 1000;
const KM_PER_DEG_LAT = 110.574;
/** The outline is drawn in the kilometre grid of Okhtyrka, whichever town is played. */
const KM_PER_DEG_LON = 111.32 * Math.cos((OKHTYRKA.origin.lat * Math.PI) / 180);
const BOX = {
  x: (country.x - country.width / 2) / KM,
  y: (country.z - country.height / 2) / KM,
  w: country.width / KM,
  h: country.height / KM,
};

interface Place {
  lat: number;
  lon: number;
}

const project = ({ lat, lon }: Place) => ({
  x: (lon - OKHTYRKA.origin.lon) * KM_PER_DEG_LON,
  y: (OKHTYRKA.origin.lat - lat) * KM_PER_DEG_LAT,
});

function put(node: HTMLElement, place: Place): void {
  const { x, y } = project(place);
  node.style.left = `${((x - BOX.x) / BOX.w) * 100}%`;
  node.style.top = `${((y - BOX.y) / BOX.h) * 100}%`;
}

function shape<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string>) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

/** The land, and the road through a town to the towns at its ends. */
function createLand(towns: readonly Town[]): SVGSVGElement {
  const svg = shape('svg', {
    viewBox: `${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`,
    'aria-hidden': 'true',
  });
  svg.append(shape('polygon', { points: outline.map(point => point.join()).join(' ') }));
  for (const town of towns)
    for (const road of availableRoads(town)) {
      const a = project(town.origin);
      const b = project(road);
      for (const name of ['edge', 'line'])
        svg.append(
          shape('path', { class: `town-map__${name}`, d: `M${a.x} ${a.y}L${b.x} ${b.y}` }),
        );
    }
  return svg;
}

export interface TownMapOptions {
  /** A question when leaving breaks something off. */
  leaving(): string | null;
  /** The player goes to another town or start. */
  left(): void;
  /** The town being played was chosen: back to its map. */
  home(): void;
}

export function createTownMap(options: TownMapOptions) {
  const towns = availableTowns();
  const pane = element('div', 'town-map');
  pane.hidden = true;
  const land = element('div', 'town-map__land');
  land.append(createLand(towns));

  const card = element('div', 'town-map__card');
  const picture = element('img', 'town-map__picture');
  picture.alt = '';
  const label = element('div', 'town-map__label');
  const go = element('a', 'town-map__go', 'Поїхати');
  card.append(picture, label, go);

  const buttons: HTMLButtonElement[] = [];
  const select = (button: HTMLElement, town: Town, road?: RoadTown): void => {
    for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
    picture.src = publicUrl((road ?? town).picture);
    if (road) label.replaceChildren(roadSign(road));
    else {
      const sign = element('img', '');
      sign.src = publicUrl(town.sign);
      sign.alt = town.name;
      label.replaceChildren(sign);
    }
    go.textContent = 'Поїхати';
    go.href = townHref(location.search, town, road);
  };
  go.addEventListener('click', event => {
    const question = options.leaving();
    if (!question || go.textContent === question) return options.left();
    event.preventDefault();
    go.textContent = question;
  });

  const marks = new Map<string, HTMLElement>();
  for (const city of cities) {
    const mark = element('span', 'town-map__city', city.name);
    mark.classList.toggle('town-map__city--small', !city.big);
    put(mark, city);
    marks.set(city.name, mark);
    land.append(mark);
  }
  let first: (() => void) | null = null;
  for (const town of towns) {
    for (const road of availableRoads(town)) {
      const stop = element('button', 'town-map__stop', road.name);
      stop.type = 'button';
      put(stop, road);
      stop.onclick = () => select(stop, town, road);
      buttons.push(stop);
      land.append(stop);
    }
    const pin = element('button', 'town-map__town');
    pin.type = 'button';
    const photo = element('img', '');
    photo.src = publicUrl(town.picture);
    photo.alt = '';
    pin.append(photo, element('b', '', town.name));
    put(pin, town.origin);
    if (town === TOWN) {
      pin.setAttribute('aria-current', 'location');
      pin.onclick = options.home;
    } else {
      pin.onclick = () => select(pin, town);
      first ??= pin.onclick as () => void;
    }
    buttons.push(pin);
    land.append(pin);
  }
  pane.append(land, card);

  return {
    element: pane,
    /** `city` was found by the search: it stands out. */
    show(shown: boolean, city?: string) {
      if (shown && pane.hidden) first?.();
      for (const [name, mark] of marks)
        mark.classList.toggle('town-map__city--found', name === city);
      pane.hidden = !shown;
    },
  };
}
