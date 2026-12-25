// Everything painted that is not an icon: windows, doors, carpets, floor, stucco and ornament.
import { seeded, type Painter } from './atlas';

export type Ctx = CanvasRenderingContext2D;

export const fill = (ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

export const white: Painter = (ctx, w, h) => fill(ctx, '#fff', 0, 0, w, h);

/** Daylight behind a lattice of white muntins. */
export const windowPane: Painter = (ctx, w, h) => {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#f4f8ff');
  sky.addColorStop(0.55, '#dcecfb');
  sky.addColorStop(1, '#c9ddd0');
  fill(ctx, sky as unknown as string, 0, 0, w, h);
  ctx.strokeStyle = '#8d8a82';
  ctx.lineWidth = w * 0.022;
  for (let i = 1; i < 5; i++) line(ctx, (w * i) / 5, 0, (w * i) / 5, h);
  for (let y = h * 0.26; y < h; y += h * 0.12) line(ctx, 0, y, w, y);
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.27, w * 0.3, Math.PI, 0);
  ctx.stroke();
  ctx.lineWidth = w * 0.06;
  ctx.strokeRect(0, 0, w, h);
};

export const line = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number): void => {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
};

/** A panelled wooden door leaf pair; the street doors add iron bands. */
export const doorWood: Painter = (ctx, w, h) => {
  fill(ctx, '#5a3318', 0, 0, w, h);
  const random = seeded(5);
  for (let i = 0; i < 260; i++) {
    ctx.strokeStyle = random() < 0.5 ? 'rgba(30,14,4,.35)' : 'rgba(150,95,45,.25)';
    ctx.lineWidth = 1 + random() * 2;
    const x = random() * w;
    line(ctx, x, random() * h, x + random() * 6 - 3, random() * h);
  }
  for (const half of [0, 0.5])
    for (const [top, size] of [
      [0.06, 0.26],
      [0.36, 0.34],
      [0.74, 0.2],
    ] as const) {
      ctx.strokeStyle = '#2b1608';
      ctx.lineWidth = w * 0.018;
      ctx.strokeRect(w * (half + 0.07), h * top, w * 0.36, h * size);
      ctx.strokeStyle = '#8a5a2c';
      ctx.lineWidth = w * 0.007;
      ctx.strokeRect(w * (half + 0.1), h * (top + 0.015), w * 0.3, h * (size - 0.03));
    }
  fill(ctx, '#1f1005', w * 0.493, 0, w * 0.014, h);
  for (const x of [0.45, 0.55]) disc(ctx, w * x, h * 0.55, w * 0.022, '#d8ac48');
};

export const disc = (ctx: Ctx, x: number, y: number, r: number, color: string): void => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

/** A red carpet with a medallion and borders. */
export const carpet: Painter = (ctx, w, h) => {
  fill(ctx, '#6e1b1d', 0, 0, w, h);
  const random = seeded(9);
  ['#c59a5a', '#1f2c46', '#a53a2c', '#d9c08a'].forEach((color, i) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w * 0.025;
    const m = w * (0.02 + i * 0.035);
    ctx.strokeRect(m, m, w - 2 * m, h - 2 * m);
  });
  for (let i = 0; i < 900; i++) {
    const x = w * (0.17 + random() * 0.66);
    const y = h * (0.1 + random() * 0.8);
    const color = ['#c59a5a', '#1f2c46', '#a53a2c'][i % 3]!;
    for (const [mx, my] of [
      [x, y],
      [w - x, y],
    ] as const)
      disc(ctx, mx, my, w * 0.007, color);
  }
  for (const [r, color] of [
    [0.26, '#1f2c46'],
    [0.2, '#c59a5a'],
    [0.13, '#8d2a22'],
    [0.06, '#d9c08a'],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, w * r, h * r, 0, 0, Math.PI * 2);
    ctx.fill();
  }
};

/** Worn stone slabs; one region is laid 2 m × 2 m. */
export const floorSlabs: Painter = (ctx, w, h) => {
  const random = seeded(21);
  const n = 4;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const tone = 176 + Math.floor(random() * 26);
      fill(ctx, `rgb(${tone},${tone - 6},${tone - 18})`, (i * w) / n, (j * h) / n, w / n, h / n);
    }
  for (let i = 0; i < 5000; i++) {
    const tone = 90 + Math.floor(random() * 140);
    disc(
      ctx,
      random() * w,
      random() * h,
      0.6 + random() * 1.8,
      `rgba(${tone},${tone - 8},${tone - 20},.35)`,
    );
  }
  ctx.strokeStyle = 'rgba(70,62,50,.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= n; i++) {
    line(ctx, (i * w) / n, 0, (i * w) / n, h);
    line(ctx, 0, (i * h) / n, w, (i * h) / n);
  }
};

/** The small patterned tiles of the middle aisle. */
export const floorPattern: Painter = (ctx, w, h) => {
  fill(ctx, '#c4b697', 0, 0, w, h);
  const s = w / 8;
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const x = i * s + s / 2;
      const y = j * s + s / 2;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      fill(ctx, (i + j) % 2 ? '#8c4a34' : '#55584a', -s * 0.26, -s * 0.26, s * 0.52, s * 0.52);
      ctx.restore();
      ctx.strokeStyle = 'rgba(80,66,48,.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(i * s, j * s, s, s);
    }
};
