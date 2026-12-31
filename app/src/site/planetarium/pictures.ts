// Signs and wall charts of the corridor, drawn in code.
import { createAtlas, type Painter, type Region } from '../cathedral/atlas';

const INK = '#e9eefc';
const NIGHT = '#0d1a3f';

const text = (
  c: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  size: number,
  most: number,
): void => {
  c.font = `600 ${size}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(line, x, y, most);
};

const sign =
  (line: string, back = '#1c3f8c'): Painter =>
  (c, w, h) => {
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff';
    text(c, line, w / 2, h * 0.54, h * 0.6, w * 0.92);
  };

const chart =
  (title: string, draw: Painter): Painter =>
  (c, w, h) => {
    c.fillStyle = NIGHT;
    c.fillRect(0, 0, w, h);
    c.fillStyle = INK;
    text(c, title, w / 2, h * 0.1, h * 0.09, w * 0.94);
    draw(c, w, h);
  };

const disc = (c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void => {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};

/** In their order from the Sun; sizes are not to scale. */
const PLANETS: readonly (readonly [string, string, number])[] = [
  ['Меркурій', '#a8a29a', 0.022],
  ['Венера', '#e8cf9a', 0.034],
  ['Земля', '#4f8fe0', 0.036],
  ['Марс', '#cf6a43', 0.028],
  ['Юпітер', '#d9b48c', 0.085],
  ['Сатурн', '#e4d09c', 0.07],
  ['Уран', '#9fdbe2', 0.05],
  ['Нептун', '#4f6fe0', 0.05],
];
const planets = chart('Планети Сонячної системи', (c, w, h) => {
  disc(c, -h * 0.42, h * 0.55, h * 0.56, '#ffc94a');
  PLANETS.forEach(([name, fill, size], i) => {
    const x = w * (0.19 + i * 0.108);
    if (name === 'Сатурн') {
      c.strokeStyle = '#cbb98a';
      c.lineWidth = h * 0.014;
      c.beginPath();
      c.ellipse(x, h * 0.5, h * size * 1.75, h * size * 0.45, -0.2, 0, Math.PI * 2);
      c.stroke();
    }
    disc(c, x, h * 0.5, h * size, fill);
    c.fillStyle = INK;
    text(c, name, x, h * (i % 2 ? 0.76 : 0.84), h * 0.05, w * 0.12);
  });
});

const PHASES = ['Молодик', 'Перша чверть', 'Повня', 'Остання чверть'];
const moon = chart('Фази Місяця', (c, w, h) => {
  PHASES.forEach((name, i) => {
    const x = w * (0.14 + i * 0.24);
    const r = h * 0.17;
    disc(c, x, h * 0.48, r, i === 2 ? '#f1ecd8' : '#27345e');
    if (i % 2) {
      // Seen from the north: the waxing half is on the right.
      c.fillStyle = '#f1ecd8';
      c.beginPath();
      c.arc(x, h * 0.48, r, -Math.PI / 2, Math.PI / 2, i === 3);
      c.fill();
    }
    c.fillStyle = INK;
    text(c, name, x, h * 0.8, h * 0.065, w * 0.22);
  });
});

export interface Pictures {
  white: Region;
  planets: Region;
  moon: Region;
  hall: Region;
  exit: Region;
}

export function paintPictures(ctx: CanvasRenderingContext2D, pixels: number): Pictures {
  const atlas = createAtlas(ctx, pixels);
  return {
    white: atlas.add(64, 64, (c, w, h) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, w, h);
    }),
    planets: atlas.add(1920, 960, planets),
    moon: atlas.add(1920, 960, moon),
    hall: atlas.add(960, 160, sign('ЗОРЯНА ЗАЛА')),
    exit: atlas.add(480, 160, sign('ВИХІД', '#14603a')),
  };
}
