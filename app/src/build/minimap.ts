// World <-> minimap for the city editor. The package's `minimap.jpg` (2048 px) shows the square
// of `terrain.n * terrain.cell` metres that starts at the terrain grid's (x0, z0) — the same
// frame the drive HUD uses. North is up: x grows to the east (right), z to the south (down).
import type { DriveSurface } from '../drive/drive';
import type { Pt } from './geometry';

export const MAP_IMAGE_PX = 2048;
export const MAP_URL = '/okhtyrka/minimap.jpg';

export interface MapFrame {
  x0: number;
  z0: number;
  size: number;
}

export function mapFrame(terrain: DriveSurface['terrain']): MapFrame {
  return { x0: terrain.x0, z0: terrain.z0, size: terrain.n * terrain.cell };
}

/** Where a world point lies on the map: fractions 0..1 from the top-left corner. */
export function toMap(frame: MapFrame, x: number, z: number): Pt {
  return [(x - frame.x0) / frame.size, (z - frame.z0) / frame.size];
}

/** The world point under a map fraction. */
export function fromMap(frame: MapFrame, fx: number, fz: number): Pt {
  return [frame.x0 + fx * frame.size, frame.z0 + fz * frame.size];
}

/** Side of the map window, metres. */
export const MAP_WINDOW_M = 2200;

/**
 * The square window of the world the minimap shows: `span` metres centred on (cx, cz), shifted
 * to stay inside the mapped square.
 */
export function windowAt(
  frame: MapFrame,
  cx: number,
  cz: number,
  span: number,
): MapFrame & {
  cx: number;
  cz: number;
} {
  const half = span / 2;
  const x0 = Math.min(Math.max(cx - half, frame.x0), frame.x0 + frame.size - span);
  const z0 = Math.min(Math.max(cz - half, frame.z0), frame.z0 + frame.size - span);
  return { x0, z0, size: span, cx, cz };
}

/** A viewport rectangle on the canvas that covers `metres` of world around a point, in CSS px. */
export function viewSpanPx(frame: MapFrame, canvasPx: number, metres: number): number {
  return Math.max(8, (metres / frame.size) * canvasPx);
}
