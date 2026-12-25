// Which colliders of drive.json are a bridge railing: solid for walkers and cars, but a car that
// hits one hard goes through. Pure.

/** Into the railing faster than this a car breaks it, m/s. */
export const RAIL_BREAK_MPS = 6;
/** The collider is a thin box under the line of the iron, m. */
const THIN_M = 0.25;
const RAIL_OFF_M = 0.25;
const CELL_M = 8;

type Segment = [number, number, number, number];

/** Row numbers of `buildings` that are railing. `railings`: runs of [x,y,z, …] (drive.json). */
export function railRows(buildings: number[][], railings: number[][]): Set<number> {
  const cells = new Map<string, Segment[]>();
  const cell = (x: number, z: number): [number, number] => [
    Math.floor(x / CELL_M),
    Math.floor(z / CELL_M),
  ];
  for (const run of railings) {
    for (let i = 0; i + 5 < run.length; i += 3) {
      const seg: Segment = [run[i]!, run[i + 2]!, run[i + 3]!, run[i + 5]!];
      const key = cell((seg[0] + seg[2]) / 2, (seg[1] + seg[3]) / 2).join();
      const list = cells.get(key);
      if (list) list.push(seg);
      else cells.set(key, [seg]);
    }
  }
  const rows = new Set<number>();
  if (!cells.size) return rows;
  const onLine = (x: number, z: number, [x0, z0, x1, z1]: Segment): boolean => {
    const long = Math.hypot(x1 - x0, z1 - z0);
    if (long < 0.05) return false;
    const along = ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / long;
    const off = Math.abs((x - x0) * (z1 - z0) - (z - z0) * (x1 - x0)) / long;
    return along >= -0.5 && along <= long + 0.5 && off < RAIL_OFF_M;
  };
  buildings.forEach((row, index) => {
    if (row.length < 10) return;
    const [ax, az, bx, bz, cx, cz, dx, dz] = row as number[];
    if (Math.hypot(dx! - ax!, dz! - az!) > THIN_M) return;
    const x = (ax! + bx! + cx! + dx!) / 4;
    const z = (az! + bz! + cz! + dz!) / 4;
    const [ix, iz] = cell(x, z);
    for (let i = ix - 1; i <= ix + 1; i++)
      for (let k = iz - 1; k <= iz + 1; k++)
        if (cells.get(`${i},${k}`)?.some(seg => onLine(x, z, seg))) rows.add(index);
  });
  return rows;
}
