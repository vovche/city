import type { Unit } from '../army/engagement';
import type { Point } from '../police/route';

export type Pursuit = {
  tank: Point | null;
  carrier: Point | null;
  escort: Point | null;
  helicopter: (Point & { searching: boolean }) | null;
  shot: { unit: Unit } | null;
};

type Driver = Point & { yaw: number };
const ICON_PX = 17;
const SEPARATION_PX = 2 * ICON_PX + 8;
const CENTRE_PX = 45;

/** Keep the player arrow legible even with a unit directly overhead. */
export function contactOffset(target: Point, car: Driver, zoom: number, limit: number) {
  const dx = target.x - car.x,
    dz = target.z - car.z;
  const length = Math.hypot(dx, dz);
  const c = Math.cos(car.yaw),
    s = Math.sin(car.yaw);
  if (length < 0.001) return { x: 0, y: -CENTRE_PX };
  const scale = Math.min(limit, Math.max(CENTRE_PX, zoom * length)) / length;
  return { x: (dx * c - dz * s) * scale, y: (dx * s + dz * c) * scale };
}

function icon(ctx: CanvasRenderingContext2D, x: number, y: number, unit: Unit, firing: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = firing ? '#ff643c' : '#17232d';
  ctx.strokeStyle = firing ? '#fff' : '#ffaf72';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, ICON_PX, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  if (unit === 'tank') {
    ctx.fillRect(-10, -5, 4, 15);
    ctx.fillRect(6, -5, 4, 15);
    ctx.fillRect(-5, -6, 10, 14);
    ctx.fillRect(-1.5, -13, 3, 10);
  } else if (unit !== 'helicopter') {
    ctx.fillRect(-10, -5, 20, 9);
    ctx.fillRect(-4, -9, 10, 5);
    ctx.fillRect(4, -11, 8, 2);
    for (const x of [-6, 6]) {
      ctx.beginPath();
      ctx.arc(x, 7, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, -7);
    ctx.lineTo(5, -7);
    ctx.moveTo(-2, -7);
    ctx.lineTo(-2, 1);
    ctx.lineTo(10, 1);
    ctx.lineTo(12, -2);
    ctx.moveTo(-8, 8);
    ctx.lineTo(2, 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-4, 1, 7, 4.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

type Pin = { x: number; y: number; unit: Unit };

/** Preserve the bearing when contacts stack. Try neighbouring radii before
 * spreading icons around the arc. Pin the source of a warning first. */
export function contacts(squad: Pursuit, car: Driver, zoom: number, limit: number) {
  const placed: Pin[] = [];
  function place(unit: Unit) {
    const at = squad[unit];
    if (!at || (unit === 'helicopter' && !squad.helicopter?.searching)) return;
    const offset = contactOffset(at, car, zoom, limit);
    const length = Math.hypot(offset.x, offset.y);
    const phi = Math.atan2(offset.y, offset.x);
    for (const shift of [0, 0.33, -0.33, 0.68, -0.68, 1, -1]) {
      for (const ring of [0, 1, -1, 2, -2, 3, -3]) {
        const radius = Math.min(limit, Math.max(CENTRE_PX, length + ring * SEPARATION_PX));
        const x = radius * Math.cos(phi + shift),
          y = radius * Math.sin(phi + shift);
        if (placed.some(p => Math.hypot(p.x - x, p.y - y) < SEPARATION_PX - 0.01)) continue;
        placed.push({ x, y, unit });
        return;
      }
    }
  }
  const firing = squad.shot?.unit;
  if (firing) place(firing);
  for (const unit of ['tank', 'helicopter', 'carrier', 'escort'] as const)
    if (unit !== firing) place(unit);
  return placed;
}

export function paintPursuit(
  ctx: CanvasRenderingContext2D,
  car: Driver,
  zoom: number,
  half: number,
  squad: Pursuit,
) {
  const limit = half - ICON_PX - 6;
  for (const pin of contacts(squad, car, zoom, limit)) {
    icon(ctx, half + pin.x, half + pin.y, pin.unit, squad.shot?.unit === pin.unit);
  }
}
