// The narthex with its painted sky, and the thick-walled doorways out.
import type { Builder, Paint } from './builder';
import type { Pictures } from './pictures';
import { DOOR_HALF, DOOR_HEIGHT, NARTHEX, NAVE_U, NAVE_V, OPENINGS } from './plan';
import { BLUE_PLASTER, WHITE } from './palette';
import { arch } from './vaults';
import { wall, type Hole, type Spot } from './walls';

const NARTHEX_SPRING = 5.2;
const NARTHEX_RISE = 2.3;

const narthexHeight = (v: number): number => NARTHEX_SPRING + NARTHEX_RISE * arch(v / NARTHEX.v1);

export type Window = (at: number, half: number, y0: number, y1: number) => Hole;

export function narthex(
  builder: Builder,
  pictures: Pictures,
  window: Window,
  openings: (middle: number, sign: number) => Hole[],
): void {
  builder.room('narthex');
  const { u0, u1, v0, v1 } = NARTHEX;
  const flat = (): number => NARTHEX_SPRING;
  const paint = BLUE_PLASTER;
  wall(builder, {
    from: [u0, v1],
    to: [u0, v0],
    paint,
    height: s => narthexHeight(v1 - s),
    holes: [{ at: v1, half: DOOR_HALF, y0: 0, y1: DOOR_HEIGHT, arch: DOOR_HALF }],
  });
  wall(builder, {
    from: [u1, v0],
    to: [u1, v1],
    paint,
    height: s => narthexHeight(v0 + s),
    holes: openings(-v0, 1),
  });
  const length = u1 - u0;
  const holes = [window(length * 0.3, 0.65, 1.6, 4.3), window(length * 0.7, 0.65, 1.6, 4.3)];
  wall(builder, { from: [u0, v0], to: [u1, v0], paint, height: flat, holes });
  wall(builder, { from: [u1, v1], to: [u0, v1], paint, height: flat, holes });
  // The vault, with the painted sky in its middle part.
  const vault = (a: number, b: number, style: Paint): void =>
    builder.sheet(
      (s, t) => {
        const v = v0 + (v1 - v0) * t;
        const slope = (narthexHeight(v + 0.05) - narthexHeight(v - 0.05)) / 0.1;
        const size = Math.hypot(slope, 1);
        return {
          p: [a + (b - a) * s, narthexHeight(v), v],
          n: [0, -1 / size, slope / size],
          // Upright for someone who comes in and looks east.
          uv: [t, 1 - s],
        };
      },
      builder.steps(b - a, 0.7),
      18,
      style,
    );
  vault(u0, -20.5, paint);
  vault(-20.5, -15.5, { color: [1.2, 1.18, 1.15], region: pictures.sky });
  vault(-15.5, u1, paint);
  // Jambs and arches through the thick wall between the narthex and the nave.
  for (const o of OPENINGS) {
    const spring = o.height - o.half;
    for (const side of [-1, 1]) {
      const v = o.v + side * o.half;
      wall(builder, {
        from: side < 0 ? [u1, v] : [-NAVE_U, v],
        to: side < 0 ? [-NAVE_U, v] : [u1, v],
        height: () => spring,
      });
    }
    soffit(builder, 'u', o.v, o.half, spring, o.half, [u1, -NAVE_U]);
  }
  builder.room('nave');
}

/** The curved ceiling of a doorway: `axis` is the way one walks through it. */
function soffit(
  builder: Builder,
  axis: 'u' | 'v',
  middle: number,
  half: number,
  spring: number,
  rise: number,
  [a, b]: readonly [number, number],
): void {
  builder.sheet(
    (s, t) => {
      const angle = Math.PI * s;
      const across = middle - half * Math.cos(angle);
      const y = spring + rise * Math.sin(angle);
      const along = a + (b - a) * t;
      const side = Math.cos(angle);
      const up = -Math.sin(angle);
      return axis === 'u'
        ? { p: [along, y, across], n: [0, up, side] }
        : { p: [across, y, along], n: [side, up, 0] };
    },
    14,
    builder.steps(Math.abs(b - a), 0.7),
    WHITE,
  );
}

/** The ways out: thick-walled doorways that end in open doors and daylight. */
export function passages(builder: Builder, pictures: Pictures): void {
  builder.room('passage');
  const spring = DOOR_HEIGHT - DOOR_HALF;
  const ways = [
    { axis: 'u' as const, from: -22, to: -26.8, out: -1 },
    { axis: 'v' as const, from: -NAVE_V, to: -14.4, out: -1 },
    { axis: 'v' as const, from: NAVE_V, to: 14.4, out: 1 },
  ];
  for (const way of ways) {
    const spot = (along: number, across: number): Spot =>
      way.axis === 'u' ? [along, across] : [across, along];
    for (const side of [-1, 1]) {
      const a = spot(way.from, side * DOOR_HALF);
      const b = spot(way.to, side * DOOR_HALF);
      // The room is on the right of the run.
      const right = way.axis === 'u' ? side < 0 : side > 0;
      const forward = way.out > 0 === right;
      wall(builder, { from: forward ? a : b, to: forward ? b : a, height: () => spring });
    }
    soffit(builder, way.axis, 0, DOOR_HALF, spring, DOOR_HALF, [way.from, way.to]);
    daylight(builder, pictures, spot, way.to, way.axis, way.out);
  }
  builder.room('nave');
}

function daylight(
  builder: Builder,
  pictures: Pictures,
  spot: (along: number, across: number) => Spot,
  end: number,
  axis: 'u' | 'v',
  out: number,
): void {
  const at = (along: number, across: number, y: number): [number, number, number] => {
    const [u, v] = spot(along, across);
    return [u, y, v];
  };
  const n: [number, number, number] = axis === 'u' ? [-out, 0, 0] : [0, 0, -out];
  builder.sheet(
    (s, t) => {
      const across = -DOOR_HALF + 2 * DOOR_HALF * s;
      const head = DOOR_HEIGHT - DOOR_HALF + Math.sqrt(Math.max(0, DOOR_HALF ** 2 - across ** 2));
      return { p: at(end, across, head * t), n };
    },
    12,
    1,
    { color: [1, 0.98, 0.93], glow: true },
  );
  // Two leaves, swung in against the sides.
  const leaf: Paint = { color: [0.9, 0.85, 0.8], region: pictures.door };
  for (const side of [-1, 1]) {
    const across = side * (DOOR_HALF - 0.08);
    const normal: [number, number, number] = axis === 'u' ? [0, 0, -side] : [-side, 0, 0];
    builder.sheet(
      (s, t) => ({
        p: at(end - out * (0.05 + 1.1 * s), across, 2.5 * t),
        n: normal,
        uv: [(side < 0 ? 0 : 0.5) + s * 0.5, t],
      }),
      4,
      8,
      leaf,
    );
  }
}
