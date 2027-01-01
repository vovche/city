// Natural Earth 1:50m admin_0_countries (public domain, naturalearthdata.com).
// Mainland and Crimea joined at Perekop, simplified in the game's kilometre grid.
import outline from './ukraine-outline.json';
import { latLonToLocal } from '../app/geo';
import type { CityPlace } from '../drive/city-places';

const places: [string, number, number][] = [
  ['Київ', 50.45, 30.52],
  ['Львів', 49.84, 24.03],
  ['Одеса', 46.48, 30.73],
  ['Харків', 49.99, 36.23],
  ['Дніпро', 48.46, 35.05],
  ['Донецьк', 48.02, 37.8],
  ['Сімферополь', 44.95, 34.1],
  ['Луганськ', 48.57, 39.31],
  ['Ужгород', 48.62, 22.29],
  ['Чернігів', 51.5, 31.29],
  ['Черкаси', 49.44, 32.06],
  ['Чернівці', 48.29, 25.94],
  ['Луцьк', 50.75, 25.34],
  ['Рівне', 50.62, 26.25],
  ['Житомир', 50.25, 28.66],
  ['Вінниця', 49.23, 28.47],
  ['Запоріжжя', 47.84, 35.14],
  ['Тернопіль', 49.55, 25.59],
  ['Івано-Франківськ', 48.92, 24.71],
  ['Хмельницький', 49.42, 26.99],
  ['Миколаїв', 46.97, 32],
  ['Херсон', 46.64, 32.62],
  ['Кропивницький', 48.51, 32.26],
  ['Севастополь', 44.62, 33.53],
  ['Маріуполь', 47.1, 37.54],
  ['Кривий Ріг', 47.91, 33.39],
  ['Ялта', 44.5, 34.17],
  ['Керч', 45.36, 36.47],
  ['Ізмаїл', 45.35, 28.84],
  ['Кременчук', 49.07, 33.42],
];
const BIG = ['Київ', 'Львів', 'Одеса', 'Дніпро', 'Донецьк', 'Сімферополь'];
/** `big`: a name to find one's way by on a small map. */
export const cities = places.map(([name, lat, lon]) => ({
  name,
  lat,
  lon,
  big: BIG.includes(name),
}));
export const overviewCities: CityPlace[] = places.map(([name, lat, lon]) => {
  const { x, z } = latLonToLocal(lat, lon);
  return {
    x,
    z,
    name,
    id: `ua-${name}`,
    category: 'settlement',
    kind: 'village',
    subtitle: 'Україна · огляд',
    distanceM: Math.hypot(x, z),
  };
});
export const country = { x: -263000, z: 215000, width: 1430000, height: 990000 };
export function countryZoom(size: number, w: number, h: number) {
  return (size * Math.min(w / country.width, h / country.height)) / Math.min(w, h);
}
export function paintUkraine(
  ctx: CanvasRenderingContext2D,
  project: (x: number, z: number) => { sx: number; sy: number },
) {
  ctx.beginPath();
  for (const [x, z] of outline) {
    const { sx, sy } = project(x! * 1000, z! * 1000);
    ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fillStyle = '#25493d';
  ctx.fill();
  ctx.strokeStyle = '#66b397';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}
