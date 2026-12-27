import { CARRIER as size } from '../../army/carrier';
import { BusDetails } from '../bus-details';
import { paint as p, sides, type Vec } from './paint';

const RUBBER = [0.087, 0.085, 0.079] as const;
const SHOULDER = [0.121, 0.116, 0.103] as const;
const HUB = [0.183, 0.199, 0.16] as const;
const R = size.radius;

/** Three offset rows interlock over the shoulder. The inner faces disappear
 * into the casing. One wheel buffer serves both sides, the spare and the escort. */
function tread(b: BusDetails, n: number) {
  function block(x: number, angle: number, tilt: number, half: number, radius: number) {
    const point = (side: number, end: number, rise: number): Vec => {
      const t = angle + end * 0.05 + side * tilt;
      return [x + side * half, Math.cos(t) * (radius + rise), Math.sin(t) * (radius + rise)];
    };
    const a = point(-1, -1, 0),
      c = point(1, -1, 0),
      d = point(1, 1, 0),
      e = point(-1, 1, 0);
    const u = point(-1, -1, -0.032),
      v = point(1, -1, -0.032),
      w = point(1, 1, -0.032),
      f = point(-1, 1, -0.032);
    const up: Vec = [0, Math.cos(angle), Math.sin(angle)];
    const along: Vec = [0, -up[2], up[1]];
    b.panel(SHOULDER, a, c, d, e, up);
    b.panel(RUBBER, e, d, w, f, along);
    b.panel(p.rubber, u, v, c, a, [0, -along[1], -along[2]]);
    b.panel(RUBBER, c, v, w, d, [1, 0, 0]);
    b.panel(p.rubber, e, f, u, a, [-1, 0, 0]);
  }
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n;
    for (const sign of sides) block(0.127 * sign, a + 0.026 * sign, 0.026 * sign, 0.057, R - 0.004);
    block(0, a + 0.072, (i % 2 === 0 ? 1 : -1) * 0.024, 0.062, R);
  }
}

export function carrierWheel(details: boolean) {
  const b = new BusDetails();
  const segments = details ? 32 : 18;
  b.turn(
    [0, 0, 0],
    [1, 0, 0],
    segments,
    [
      [0.206, -0.159, -1, p.black],
      [0.425, -0.179, -0.96, p.rubber],
      [R - 0.048, -0.184, -0.51, RUBBER],
      [R - 0.019, -0.138, 0, RUBBER],
      [R - 0.019, 0.138, 0, p.rubber],
      [R - 0.046, 0.188, 0.56, RUBBER],
      [0.446, 0.197, 0.95, SHOULDER],
      [0.384, 0.209, 0.98, RUBBER],
      [0.33, 0.204, 1, RUBBER],
      [0.308, 0.19, 1, p.rubber],
      [0.304, 0.205, 0.47, HUB],
      [0.277, 0.204, 1, p.edge],
      [0.263, 0.165, 0.42, p.black],
      [0.239, 0.165, 1, HUB],
      [0.205, 0.196, 0.85, p.leaf],
      [0.137, 0.198, 1, p.field],
      [0.121, 0.225, 0.55, HUB],
      [0.091, 0.235, 1, p.leaf],
      [0.085, 0.243, 0.47, p.edge],
      [0.072, 0.245, 1, HUB],
    ],
    true,
  );
  if (details) {
    tread(b, 36);
    // Bead-lock bolts, hub ring and cast lettering ridges.
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 10,
        co = Math.cos(a),
        si = Math.sin(a);
      b.boxes.push([p.steel, 0.018, 0.023, 0.023, 0.209, co * 0.291, si * 0.291]);
      if (i % 2 === 0) {
        b.boxes.push(
          [p.black, 0.012, 0.042, 0.042, 0.199, co * 0.166, si * 0.166],
          [p.edge, 0.023, 0.023, 0.023, 0.209, co * 0.166, si * 0.166],
        );
      }
      if (i % 5 < 3)
        b.tube(
          SHOULDER,
          0.009,
          [0.205, 0.367 * co, 0.367 * si],
          [0.207, 0.405 * co, 0.405 * si],
          4,
        );
    }
  }
  return b.data();
}
