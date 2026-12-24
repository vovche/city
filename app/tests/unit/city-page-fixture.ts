// A small invented tile and a reader of packed pages, for the tests of the page renderer.
// All coordinates are multiples of 1/32 m, which every frame of a page stores exactly.
import {
  CELLS_PER_SIDE,
  FINE_CELLS,
  FRAME_WORDS,
  HEIGHT_STEPS,
  KEY_FRAME_BITS,
  POSITION_BYTES,
  RANGE,
  RANGE_WORDS,
  SURFACE_BYTES,
  type CityPage,
  type PageLook,
} from '../../src/render/city/page-format';
import type { SourcePart, TileSource } from '../../src/render/city/page-source';

export const BOUNDS = [-460, -460, 460, 460] as const;
export const GROUND_Y = 2;

type Point = readonly [number, number, number];
type Quad = readonly [Point, Point, Point, Point];

/** Corners run anticlockwise when seen from the side the quad faces. */
function toPart(material: string, quads: readonly Quad[], node = 'okhtyrka'): SourcePart {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (const quad of quads) {
    const first = positions.length / 3;
    const [a, b, c] = quad;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...n);
    for (const corner of quad) {
      positions.push(...corner);
      normals.push(...n.map(value => value / length));
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  return {
    node,
    material,
    look: 0,
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    uv: null,
    ambient: null,
    indices: Uint16Array.from(indices),
  };
}

const flat = (x0: number, z0: number, x1: number, z1: number, y: number): Quad => [
  [x0, y, z0],
  [x0, y, z1],
  [x1, y, z1],
  [x1, y, z0],
];

/** Four walls and a lid. */
export function box(x: number, z: number, wide: number, deep: number, high: number): Quad[] {
  const [x0, x1, z0, z1] = [x - wide / 2, x + wide / 2, z - deep / 2, z + deep / 2];
  const [low, top] = [GROUND_Y, GROUND_Y + high];
  const wall = (ax: number, az: number, bx: number, bz: number): Quad => [
    [ax, low, az],
    [bx, low, bz],
    [bx, top, bz],
    [ax, top, az],
  ];
  return [
    wall(x0, z1, x1, z1),
    wall(x1, z1, x1, z0),
    wall(x1, z0, x0, z0),
    wall(x0, z0, x0, z1),
    flat(x0, z0, x1, z1, top),
  ];
}

/** Lawn, a street, a house, a church that can be taken out, a pole, and a rail far outside. */
export function inventedTile(): TileSource {
  const parts = [
    toPart('green_grass', [flat(-460, -460, 460, 460, GROUND_Y)]),
    toPart('road_major', [flat(90, -40, 100, 40, GROUND_Y)]),
    toPart('brick_red', box(-200, 50, 8, 6, 3)),
    toPart('brick_red', box(0, 0, 12, 20, 16), 'hero_lod_church'),
    toPart('pole_wood', box(300, -300, 0.25, 0.25, 8)),
    toPart('rail_steel', box(3000, 10, 40, 0.125, 0.25)),
  ];
  const looks = [...new Set(parts.map(({ material }) => material))].map((name): PageLook => ({
    name,
    colour: [0.5, 0.5, 0.5, 1],
    metal: 0,
    rough: 1,
    glow: [0, 0, 0],
    image: null,
  }));
  for (const part of parts) part.look = looks.findIndex(({ name }) => name === part.material);
  return { parts, looks };
}

export interface ReadVertex {
  x: number;
  y: number;
  z: number;
  normal: Point;
  /** Metres above its own foot, in the coarse steps of the page. */
  foot: number;
  seed: number;
  flags: number;
  material: string;
}

/** What the vertex shader makes of vertex number `v`. */
export function readVertex(page: CityPage, v: number): ReadVertex {
  const place = new Int16Array(page.vertices, 0, page.vertexCount * 4);
  const words = new Uint16Array(page.vertices, 0, page.vertexCount * 4);
  const surface = page.vertexCount * POSITION_BYTES + v * SURFACE_BYTES;
  const bytes = new Uint8Array(page.vertices, surface, SURFACE_BYTES);
  const signed = new Int8Array(page.vertices, surface, SURFACE_BYTES);
  const key = words[v * 4 + 3]!;
  const frame = key & ((1 << KEY_FRAME_BITS) - 1);
  const cell = (page.bounds[2] - page.bounds[0]) / CELLS_PER_SIDE;
  const at = (frame - FINE_CELLS) * FRAME_WORDS;
  const [midX, midZ, step] =
    frame < FINE_CELLS
      ? [
          page.bounds[0] + ((frame % CELLS_PER_SIDE) + 0.5) * cell,
          page.bounds[1] + (Math.floor(frame / CELLS_PER_SIDE) + 0.5) * cell,
          1 / page.fineSteps,
        ]
      : [page.frames[at]!, page.frames[at + 1]!, page.frames[at + 2]!];
  let nx = signed[0]! / 127;
  let nz = signed[1]! / 127;
  const ny = 1 - Math.abs(nx) - Math.abs(nz);
  if (ny < 0)
    [nx, nz] = [(1 - Math.abs(nz)) * (nx < 0 ? -1 : 1), (1 - Math.abs(nx)) * (nz < 0 ? -1 : 1)];
  const length = Math.hypot(nx, ny, nz);
  return {
    x: midX + place[v * 4]! * step,
    y: place[v * 4 + 1]! / HEIGHT_STEPS,
    z: midZ + place[v * 4 + 2]! * step,
    normal: [nx / length, ny / length, nz / length],
    foot: bytes[2]! / 4,
    seed: bytes[3]!,
    flags: bytes[13]!,
    material: page.looks[key >> KEY_FRAME_BITS]!.name,
  };
}

export const readIndices = (page: CityPage): Uint16Array | Uint32Array =>
  page.indexBytes === 2 ? new Uint16Array(page.indices) : new Uint32Array(page.indices);

export interface ReadRange {
  bucket: number;
  first: number;
  ends: number[];
  box: number[];
}

export const readRanges = (page: CityPage): ReadRange[] =>
  Array.from({ length: page.ranges.length / RANGE_WORDS }, (_, r) => ({
    bucket: page.ranges[r * RANGE_WORDS + RANGE.bucket]!,
    first: page.ranges[r * RANGE_WORDS + RANGE.first]!,
    ends: [...page.ranges.subarray(r * RANGE_WORDS + RANGE.ends, (r + 1) * RANGE_WORDS)],
    box: [...page.boxes.subarray(r * 6, r * 6 + 6)],
  }));

/** A triangle as text, whatever corner it starts with. */
export function triangleKey(corners: readonly { x: number; y: number; z: number }[]): string {
  const names = corners.map(({ x, y, z }) => `${x},${y},${z}`);
  const start = names.indexOf([...names].sort()[0]!);
  return [0, 1, 2].map(k => names[(start + k) % 3]!).join(' ');
}
