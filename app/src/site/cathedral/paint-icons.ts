// Icons painted in code: stylised figures on a sky ground with gold halos. They depict nobody
// in particular and copy no existing picture.
import { seeded, type Painter } from './atlas';

const ROBES = ['#8d1f24', '#1f4f8f', '#2f6b45', '#7a3b73', '#a8661f', '#5b2a1c'];
const SKIN = ['#d9a577', '#cc9466', '#e2b58b'];
const HAIR = ['#4a2e1b', '#2f1d12', '#7a5b3a', '#b8ada0'];

type Ctx = CanvasRenderingContext2D;

const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
};

const shape = (ctx: Ctx, points: readonly number[], fill: string): void => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.closePath();
  ctx.fill();
};

const ground = (ctx: Ctx, w: number, h: number, sky: string, low: string): void => {
  const fade = ctx.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, sky);
  fade.addColorStop(0.72, low);
  fade.addColorStop(0.76, '#8a7a45');
  fade.addColorStop(1, '#4d4526');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, h);
};

/** A standing or half figure; `s` is the head radius. */
function figure(ctx: Ctx, x: number, top: number, s: number, seed: number, halo = true): void {
  const random = seeded(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const robe = pick(ROBES);
  const cloak = pick(ROBES.filter(color => color !== robe));
  const head = top + s * 1.5;
  if (halo) {
    oval(ctx, x, head, s * 1.75, s * 1.75, '#e8bd4c');
    ctx.strokeStyle = '#8c6418';
    ctx.lineWidth = s * 0.14;
    ctx.stroke();
  }
  const foot = head + s * 8.6;
  shape(
    ctx,
    [x - s * 1.3, head + s, x + s * 1.3, head + s, x + s * 2.1, foot, x - s * 2.1, foot],
    robe,
  );
  const side = random() < 0.5 ? -1 : 1;
  shape(
    ctx,
    [
      x - side * s * 1.4,
      head + s,
      x + side * s * 0.3,
      head + s * 1.4,
      x - side * s * 0.2,
      head + s * 6.4,
      x - side * s * 2.2,
      head + s * 7.4,
    ],
    cloak,
  );
  ctx.strokeStyle = 'rgba(255,230,170,.45)';
  ctx.lineWidth = s * 0.12;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * s * 0.35, head + s * 3);
    ctx.quadraticCurveTo(x + i * s * 0.8, head + s * 5.5, x + i * s * 0.7, foot - s * 0.3);
    ctx.stroke();
  }
  const hair = pick(HAIR);
  oval(ctx, x, head - s * 0.12, s * 0.92, s * 1.12, hair);
  oval(ctx, x, head + s * 0.12, s * 0.66, s * 0.88, pick(SKIN));
  if (random() < 0.5) oval(ctx, x, head + s * 0.85, s * 0.46, s * 0.5, hair);
  for (const eye of [-0.27, 0.27]) oval(ctx, x + eye * s, head, s * 0.11, s * 0.08, '#3a2414');
  const hand = head + s * 3.1;
  oval(ctx, x + side * s * 0.55, hand, s * 0.42, s * 0.55, SKIN[1]!);
  if (random() < 0.5)
    shape(
      ctx,
      [
        x - s * 0.6,
        hand,
        x + s * 0.5,
        hand,
        x + s * 0.5,
        hand + s * 1.6,
        x - s * 0.6,
        hand + s * 1.6,
      ],
      '#b98a2e',
    );
}

/** One saint in an arched niche. */
export const saint =
  (seed: number): Painter =>
  (ctx, w, h) => {
    ground(ctx, w, h, '#2f7f96', '#a9d6d3');
    figure(ctx, w / 2, h * 0.07, w * 0.13, seed);
  };

/** A scene of several small figures: the feasts of the middle row. */
export const feast =
  (seed: number, people = 5): Painter =>
  (ctx, w, h) => {
    const random = seeded(seed * 77);
    ground(ctx, w, h, '#3f7f9e', '#c3dccd');
    shape(
      ctx,
      [w * 0.08, h * 0.76, w * 0.14, h * 0.22, w * 0.34, h * 0.3, w * 0.38, h * 0.76],
      '#c9a877',
    );
    for (let i = 0; i < people; i++) {
      const x = w * (0.12 + (0.76 * i) / Math.max(1, people - 1)) + (random() - 0.5) * w * 0.06;
      figure(ctx, x, h * (0.18 + random() * 0.18), h * 0.062, seed * 13 + i, i === people >> 1);
    }
  };

/** The supper: a long table with figures behind it. */
export const supper: Painter = (ctx, w, h) => {
  ground(ctx, w, h, '#4a6f86', '#b8c9b4');
  for (let i = 0; i < 11; i++)
    figure(ctx, w * (0.09 + i * 0.082), h * (i === 5 ? 0.1 : 0.2), h * 0.085, 900 + i, i === 5);
  ctx.fillStyle = '#e9e2d0';
  ctx.fillRect(w * 0.05, h * 0.68, w * 0.9, h * 0.16);
  ctx.fillStyle = '#9c3128';
  ctx.fillRect(w * 0.05, h * 0.84, w * 0.9, h * 0.16);
  for (let i = 0; i < 7; i++)
    oval(ctx, w * (0.16 + i * 0.113), h * 0.7, w * 0.018, h * 0.03, '#d0a84a');
};

/** The protecting veil: a woman in a red mantle holding a white veil over a crowd. */
export const veil: Painter = (ctx, w, h) => {
  const sky = ctx.createRadialGradient(w / 2, h * 0.25, 10, w / 2, h * 0.3, h * 0.8);
  sky.addColorStop(0, '#f0cf7a');
  sky.addColorStop(0.4, '#7a6a44');
  sky.addColorStop(1, '#22201c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const s = w * 0.075;
  figure(ctx, w / 2, h * 0.16, s, 41);
  shape(
    ctx,
    [w * 0.5, h * 0.19, w * 0.68, h * 0.34, w * 0.72, h * 0.7, w * 0.6, h * 0.46],
    '#8d1f24',
  );
  shape(
    ctx,
    [w * 0.5, h * 0.19, w * 0.32, h * 0.34, w * 0.28, h * 0.7, w * 0.4, h * 0.46],
    '#8d1f24',
  );
  ctx.strokeStyle = '#f4eee0';
  ctx.lineWidth = w * 0.035;
  ctx.beginPath();
  ctx.moveTo(w * 0.22, h * 0.44);
  ctx.quadraticCurveTo(w * 0.5, h * 0.62, w * 0.78, h * 0.44);
  ctx.stroke();
  for (let i = 0; i < 14; i++)
    figure(
      ctx,
      w * (0.08 + (i % 7) * 0.14),
      h * (0.68 + (i >= 7 ? 0.11 : 0)),
      s * 0.42,
      60 + i,
      false,
    );
};

/** Mother and child, half length, on gold. */
export const motherAndChild =
  (seed: number): Painter =>
  (ctx, w, h) => {
    const gold = ctx.createRadialGradient(w / 2, h * 0.4, 10, w / 2, h * 0.5, h * 0.75);
    gold.addColorStop(0, '#f4d684');
    gold.addColorStop(1, '#8a5f1c');
    ctx.fillStyle = gold;
    ctx.fillRect(0, 0, w, h);
    figure(ctx, w * 0.55, h * 0.08, w * 0.14, seed);
    figure(ctx, w * 0.33, h * 0.34, w * 0.09, seed + 7);
  };

/** A half-length saint in a round frame, for the pendentives and royal doors. */
export const medallion =
  (seed: number): Painter =>
  (ctx, w, h) => {
    oval(ctx, w / 2, h / 2, w / 2, h / 2, '#d9ab45');
    oval(ctx, w / 2, h / 2, w * 0.44, h * 0.44, '#4a3a24');
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, w * 0.42, h * 0.42, 0, 0, Math.PI * 2);
    ctx.clip();
    ground(ctx, w, h * 1.5, '#5a3b22', '#a4713c');
    figure(ctx, w / 2, h * 0.14, w * 0.12, seed);
    ctx.restore();
  };
