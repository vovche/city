// The map's kit sheet has one cell per material. The lower triangle gives a wall or
// opening's true dimensions even if mesh compression reordered the triangles.
import type { SourcePart } from '../page-source';

/** Centre of the bottom edge in metres and the unit vector to the viewer's right. */
interface KitFace {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  width: number;
  height: number;
  cell: number;
}

const CELLS = 8;
const GUTTER = 8.5 / 256;
const UV_SLOP = 0.006;
const EDGE_M = 0.025;
const MIN_WIDTH_M = 0.42;
const MAX_WIDTH_M = 31;
const MIN_HEIGHT_M = 0.4;
const MAX_HEIGHT_M = 32;

/** U can run either way around the building, V runs down. Omit gables and partial faces. */
function visitKitFaces(part: SourcePart, visit: (f: KitFace) => void): void {
  const { positions: p, indices: ids, uv } = part;
  if (part.material !== 'kit_atlas' || !uv) return;
  for (let i = 0; i < ids.length; i += 3) {
    let a = ids[i]!,
      b = ids[i + 1]!,
      top = ids[i + 2]!;
    if (p[3 * a + 1]! > p[3 * top + 1]!) [a, top] = [top, a];
    if (p[3 * b + 1]! > p[3 * top + 1]!) [b, top] = [top, b];
    if (Math.abs(p[3 * a + 1]! - p[3 * b + 1]!) > EDGE_M) continue;
    if (uv[2 * a]! > uv[2 * b]!) [a, b] = [b, a];
    const u = uv[2 * a]! * CELLS;
    const v = uv[2 * a + 1]! * CELLS;
    const col = Math.floor(u),
      row = Math.floor(v);
    if (
      col < 0 ||
      col >= CELLS ||
      row < 0 ||
      row >= CELLS ||
      Math.abs(u - col - GUTTER) > UV_SLOP ||
      Math.abs(1 + row - v - GUTTER) > UV_SLOP ||
      Math.abs(uv[2 * b + 1]! * CELLS - v) > UV_SLOP ||
      Math.floor(uv[2 * b]! * CELLS) !== col ||
      Math.floor(uv[2 * top + 1]! * CELLS) !== row ||
      Math.abs(uv[2 * b]! - uv[2 * top]!) * CELLS > UV_SLOP
    )
      continue;
    const cell = row * CELLS + col;
    if (isOpening(cell)) {
      if (
        Math.abs(1 + col - uv[2 * b]! * CELLS - GUTTER) > UV_SLOP ||
        Math.abs(uv[2 * top + 1]! * CELLS - row - GUTTER) > UV_SLOP
      )
        continue;
    } else if (!((cell >= 11 && cell <= 18) || (cell >= 56 && cell <= 59))) continue;

    const ax = 3 * a,
      bx = 3 * b,
      cx = 3 * top;
    if (Math.abs(p[bx]! - p[cx]!) > EDGE_M || Math.abs(p[bx + 2]! - p[cx + 2]!) > EDGE_M) continue;
    const dx = p[ax]! - p[bx]!,
      dz = p[ax + 2]! - p[bx + 2]!;
    const width = Math.hypot(dx, dz),
      y = p[ax + 1]!,
      height = p[cx + 1]! - y;
    if (
      width < MIN_WIDTH_M ||
      width > MAX_WIDTH_M ||
      height < MIN_HEIGHT_M ||
      height > MAX_HEIGHT_M
    )
      continue;
    const orientation = dz * part.normals[ax]! - dx * part.normals[ax + 2]! > 0 ? -1 : 1;
    visit({
      x: p[bx]! + dx * 0.5,
      y,
      z: p[bx + 2]! + dz * 0.5,
      tx: (orientation * dx) / width,
      tz: (orientation * dz) / width,
      width,
      height,
      cell,
    });
  }
}

/** x, y, z, cell, tangent x/z, width and height in metres. Only the transforms
 * travel with the tile. The same two meshes serve the whole town. */
export const FRAME_FLOATS = 8;
const FIRST_STOREY_M = 2.85;
const MIN_EAVE_M = 3.3;
const MAX_EAVE_M = 9;
const MIN_ROOF_RUN_M = 5;

export function isOpening(cell: number): boolean {
  return (cell >= 19 && cell <= 28) || cell === 60 || cell === 61;
}

const CELL_M = 24;
const GRID_STRIDE = 65536;
const MAX_OFFSET_M = 0.145;
const ALIGN_COS = 0.98;
const grid = (x: number, z: number) =>
  Math.floor(x / CELL_M) * GRID_STRIDE + Math.floor(z / CELL_M);

/** tile-repair turns inside-out shells and recesses them behind the old windows.
 * Their separate sashes still face the old way. Match to the repaired plane,
 * accepting only a candidate just behind the glass on the same line. */
function facing(f: KitFace, walls: readonly KitFace[]): number {
  for (const w of walls) {
    const dot = f.tx * w.tx + f.tz * w.tz;
    if (Math.abs(dot) < ALIGN_COS || f.y < w.y || f.y + f.height > w.y + w.height) continue;
    const dx = f.x - w.x,
      dz = f.z - w.z;
    const out = dz * w.tx - dx * w.tz;
    if (out > 0 && out < MAX_OFFSET_M && Math.abs(dx * w.tx + dz * w.tz) < w.width / 2)
      return Math.sign(dot);
  }
  return 1;
}

export function kitFrames(
  parts: readonly SourcePart[],
  ground: (x: number, z: number) => number,
): Float32Array | undefined {
  const rows: number[] = [];
  const panes: KitFace[] = [];
  const walls = new Map<number, KitFace[]>();
  const add = ({ x, y, z, cell, tx, tz, width, height }: KitFace, side = 1) => {
    rows.push(x, y, z, cell, tx * side, tz * side, width, height);
  };
  const measure = (f: KitFace) => {
    const { cell, x, y, z, width, height, tx, tz } = f;
    if (isOpening(cell)) {
      // Shop displays and basement vents have their own surrounds in the map.
      if (cell !== 23 && cell !== 24 && y - ground(x, z) <= FIRST_STOREY_M) panes.push(f);
      return;
    }
    const dx = width * 0.5 * Math.abs(tx) + MAX_OFFSET_M,
      dz = width * 0.5 * Math.abs(tz) + MAX_OFFSET_M;
    for (let i = Math.floor((x - dx) / CELL_M); i <= Math.floor((x + dx) / CELL_M); i++) {
      for (let j = Math.floor((z - dz) / CELL_M); j <= Math.floor((z + dz) / CELL_M); j++) {
        const key = i * GRID_STRIDE + j;
        const list = walls.get(key);
        if (list) list.push(f);
        else walls.set(key, [f]);
      }
    }
    if (height >= MIN_EAVE_M && height < MAX_EAVE_M && width > MIN_ROOF_RUN_M) add(f);
  };
  for (const part of parts) visitKitFaces(part, measure);
  for (const f of panes) add(f, facing(f, walls.get(grid(f.x, f.z)) ?? []));
  return rows.length ? Float32Array.from(rows) : undefined;
}
