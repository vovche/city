// The lyceum's painted pictures, drawn in code on one canvas: boards, posters, door signs,
// floors, windows. No portraits and no real people.
import { createAtlas, seeded, type Painter, type Region } from '../cathedral/atlas';
import { ROOMS, type Theme } from './plan';

const FONT = 'system-ui, sans-serif';

const fill = (ctx: CanvasRenderingContext2D, color: string, w: number, h: number): void => {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
};
const text = (
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  maxWidth?: number,
): void => {
  ctx.fillStyle = color;
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y, maxWidth);
};

const BOARD_LINES: Record<Theme, readonly string[]> = {
  math: ['a² + b² = c²', 'S = πr²', '3x + 7 = 22'],
  ukrainian: ['Іменник · дієслово', 'Ми любимо рідну мову', 'Вправа: відмінки'],
  literature: ['Тема: казка', 'Головні герої', 'Що вчить нас твір?'],
  history: ['Київська Русь', 'IX — XIII ст.', 'Стрічка часу'],
  music: ['♪ ♫ ♬ ♩ ♪', 'До ре мі фа соль', 'Співаємо разом'],
  geography: ['Материки та океани', 'Широта · довгота', 'Річки України'],
  english: ['Hello, friends!', 'What is your name?', 'I like my school'],
  biology: ['Будова клітини', 'Фотосинтез', 'CO₂ + H₂O → O₂'],
  physics: ['v = s / t', 'F = m · a', 'Світло і тінь'],
  chemistry: ['H₂O · NaCl · CO₂', 'Періодична система', 'Досліди'],
  informatics: ['Алгоритм', 'якщо — то — інакше', 'for i in range(10)'],
  art: ['Теплі кольори', 'Перспектива', 'Малюємо осінь'],
  primary: ['Аа Бб Вв Гг', '2 + 3 = 5', 'Ми — дружний клас!'],
  other: ['Ласкаво просимо!', 'Доброго дня', ''],
};

const board =
  (lines: readonly string[]): Painter =>
  (ctx, w, h) => {
    fill(ctx, '#8a6a45', w, h);
    ctx.fillStyle = '#2f5d4a';
    ctx.fillRect(10, 10, w - 20, h - 20);
    lines.forEach((line, i) => text(ctx, line, w / 2, 55 + i * 68, 38, '#eef4ea', w - 60));
  };

const sign =
  (name: string): Painter =>
  (ctx, w, h) => {
    fill(ctx, '#1f4f7a', w, h);
    ctx.strokeStyle = '#f2f2ea';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    text(ctx, name, w / 2, h / 2 + 2, 40, '#ffffff', w - 28);
  };

const COLORS = ['#d9534f', '#f0a030', '#4a9d5b', '#3b7ec2', '#8a5fbf', '#2aa6a0'];

/** Six child-friendly wall pictures. */
const posters: readonly Painter[] = [
  (ctx, w, h) => {
    fill(ctx, '#fdf6e3', w, h);
    text(ctx, 'Абетка', w / 2, 30, 34, '#b03a2e');
    [...'АБВГДЕЖЗИІКЛМНОПРСТ'].forEach((letter, i) =>
      text(ctx, letter, 34 + (i % 4) * 62, 80 + Math.floor(i / 4) * 52, 36, COLORS[i % 6]!),
    );
  },
  (ctx, w, h) => {
    fill(ctx, '#101a38', w, h);
    text(ctx, 'Сонячна система', w / 2, 28, 26, '#ffe9a8');
    ['#ffd23f', '#b9a58c', '#e6b36a', '#4f94d4', '#c1583a', '#d9a066', '#cdbb7e'].forEach(
      (color, i) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(30 + i * 34, 190 + Math.sin(i * 1.7) * 60, i ? 10 + (i % 3) * 5 : 26, 0, 7);
        ctx.fill();
      },
    );
  },
  (ctx, w, h) => {
    fill(ctx, '#bfe0f2', w, h);
    text(ctx, 'Наша планета', w / 2, 30, 30, '#14456b');
    const random = seeded(5);
    ctx.fillStyle = '#6aaf5b';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(40 + random() * 180, 90 + random() * 220, 20 + random() * 40, 30, random(), 0, 7);
      ctx.fill();
    }
  },
  (ctx, w, h) => {
    fill(ctx, '#eaf7ff', w, h);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(200, 60, 34, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#6aaf5b';
    ctx.fillRect(0, h - 110, w, 110);
    ctx.fillStyle = '#c0603a';
    ctx.fillRect(60, h - 190, 100, 90);
    ctx.fillStyle = '#7a2e20';
    ctx.beginPath();
    ctx.moveTo(48, h - 188);
    ctx.lineTo(110, h - 250);
    ctx.lineTo(172, h - 188);
    ctx.fill();
  },
  (ctx, w, h) => {
    fill(ctx, '#fff7df', w, h);
    text(ctx, 'Табличка множення', w / 2, 28, 24, '#1f4f7a');
    for (let i = 1; i <= 9; i++)
      text(ctx, `7 × ${i} = ${7 * i}`, w / 2, 45 + i * 34, 28, COLORS[i % 6]!);
  },
  (ctx, w, h) => {
    fill(ctx, '#f4f0ff', w, h);
    text(ctx, 'Бережи природу', w / 2, 40, 28, '#3a6b35');
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = COLORS[i % 6]!;
      ctx.beginPath();
      ctx.arc(50 + (i % 3) * 78, 110 + Math.floor(i / 3) * 80, 28, 0, 7);
      ctx.fill();
    }
  },
];

const view: Painter = (ctx, w, h) => {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#9fc9ee');
  sky.addColorStop(1, '#e8f4fb');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const random = seeded(9);
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = ['#5f8f4a', '#76a457', '#4d7a42'][i % 3]!;
    ctx.beginPath();
    ctx.arc(random() * w, h - 20 - random() * 60, 22 + random() * 26, 0, 7);
    ctx.fill();
  }
};
const parquet: Painter = (ctx, w, h) => {
  // No see-through joints: the shader drops transparent texels.
  fill(ctx, '#8a5a30', w, h);
  const random = seeded(3);
  for (let y = 0; y < h; y += 32)
    for (let x = (y / 32) % 2 ? -64 : 0; x < w; x += 128) {
      const l = 52 + random() * 10;
      ctx.fillStyle = `hsl(32, 48%, ${l}%)`;
      ctx.fillRect(x, y, 127, 31);
    }
};
const tiles: Painter = (ctx, w, h) => {
  fill(ctx, '#b9b2a4', w, h);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#d8d2c4' : '#e7e2d6';
      ctx.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
    }
};
const books: Painter = (ctx, w, h) => {
  fill(ctx, '#5a4030', w, h);
  const random = seeded(4);
  for (let row = 0; row < 4; row++)
    for (let x = 4; x < w - 16;) {
      const width = 10 + random() * 14;
      const height = 40 + random() * 18;
      ctx.fillStyle = COLORS[Math.floor(random() * 6)]!;
      ctx.fillRect(x, row * 64 + 62 - height, width, height);
      x += width + 2;
    }
};
const screen: Painter = (ctx, w, h) => {
  fill(ctx, '#12324f', w, h);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = COLORS[(i + 2) % 6]!;
    ctx.fillRect(16 + (i % 3) * 16, 16 + i * 17, 60 + ((i * 47) % 100), 8);
  }
};
const door: Painter = (ctx, w, h) => {
  fill(ctx, '#a9784b', w, h);
  ctx.strokeStyle = '#6e4a2c';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, w - 36, h * 0.45);
  ctx.strokeRect(18, h * 0.55, w - 36, h * 0.4);
  ctx.fillStyle = '#e8d9a0';
  ctx.fillRect(w - 34, h * 0.5, 16, 10);
};

export interface Pictures {
  white: Region;
  view: Region;
  parquet: Region;
  tiles: Region;
  books: Region;
  screen: Region;
  door: Region;
  posters: readonly Region[];
  board(theme: Theme): Region;
  sign(name: string): Region;
}

export function paintPictures(ctx: CanvasRenderingContext2D, pixels: number): Pictures {
  const atlas = createAtlas(ctx, pixels);
  const white = atlas.add(16, 16, (c, w, h) => fill(c, '#ffffff', w, h));
  const common = {
    view: atlas.add(256, 256, view),
    parquet: atlas.add(256, 256, parquet),
    tiles: atlas.add(256, 256, tiles),
    books: atlas.add(256, 256, books),
    screen: atlas.add(192, 128, screen),
    door: atlas.add(128, 320, door),
    posters: posters.map(paint => atlas.add(260, 360, paint)),
  };
  const boards = new Map(
    (Object.keys(BOARD_LINES) as Theme[]).map(theme => [
      theme,
      atlas.add(512, 240, board(BOARD_LINES[theme])),
    ]),
  );
  const names = [
    ...ROOMS.map(room => room.name),
    'Туалет для дівчат',
    'Туалет для хлопців',
    'Вихід',
    'Наші досягнення',
  ];
  const signs = new Map(
    [...new Set(names)].map(name => [name, atlas.add(448, 80, sign(name))] as const),
  );
  return {
    white,
    ...common,
    board: theme => boards.get(theme)!,
    sign: name => signs.get(name)!,
  };
}
