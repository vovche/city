// The raised highway (map/sources/embankments): nothing of the street furniture on its slopes, and
// its bus stops on the platforms the map has at deck height.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { yawTowards } from './site';

type Row = number[];

/** Nothing planned for a street stands closer to the axis of a raised road than this, m. */
const CLEAR_M = 17;
/** The middle of a shelter from the axis of the highway, on its platform, m. */
const SHELTER_M = 10.5;

export function onHighway(
  things: Record<string, Row[]>,
  decks: readonly (readonly number[])[],
  sources: string,
): void {
  const entries = readdirSync(sources).map(
    name =>
      JSON.parse(readFileSync(join(sources, name), 'utf8')) as {
        halfWidth: number;
        shoulder?: number;
        stops?: [number, number][];
      },
  );
  // Drive rows as wide as a crown are the decks themselves; the wider and narrower ones are slopes,
  // ramps and river bridges.
  const crowns = entries.map(e => +(e.halfWidth + (e.shoulder ?? 0)).toFixed(2));
  const points: [x: number, z: number, y: number, tx: number, tz: number][] = [];
  for (const row of decks) {
    if (!crowns.includes(row[0]!)) continue;
    for (let i = 4; i < row.length; i += 3) {
      const [ax, az, ay, bx, bz] = row.slice(i - 3, i + 2) as [
        number,
        number,
        number,
        number,
        number,
      ];
      const long = Math.hypot(bx - ax, bz - az);
      if (long) points.push([ax, az, ay, (bx - ax) / long, (bz - az) / long]);
    }
  }
  const nearest = (x: number, z: number) => {
    let best = points[0]!;
    let far = Infinity;
    for (const point of points) {
      const d = (point[0] - x) ** 2 + (point[1] - z) ** 2;
      if (d < far) [best, far] = [point, d];
    }
    return { point: best, far: Math.sqrt(far) };
  };
  if (!points.length) return;
  for (const [name, rows] of Object.entries(things))
    things[name] = rows.filter(row => nearest(row[0]!, row[2]!).far > CLEAR_M);
  const put = (name: string, row: Row) => (things[name] ??= []).push(row.map(v => +v.toFixed(3)));
  for (const [sx, sz] of entries.flatMap(e => e.stops ?? [])) {
    const { point, far } = nearest(sx, sz);
    if (far > 25) continue;
    const [x, z, y, tx, tz] = point;
    const side = (sx - x) * -tz + (sz - z) * tx > 0 ? 1 : -1;
    const [ox, oz] = [-tz * side, tx * side];
    const yaw = yawTowards(-ox, -oz);
    const at = (name: string, out: number, along: number) =>
      put(name, [x + ox * out + tx * along, y - 0.02, z + oz * out + tz * along, yaw, 0.5]);
    at('bus_stop_b', SHELTER_M, 0);
    at('stop_sign', SHELTER_M - 2, 3.8);
    at('bin_a', SHELTER_M, -3.4);
  }
}
