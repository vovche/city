// What shines in a tile besides its windows: street lamps, signs of shops, bus shelters and
// traffic lights, found by the materials the generator gives them. Pure, runs in the worker.
import { lampHeads } from '../../lamps/lamp-sites';

export const LIGHT_KIND = { lamp: 0, shop: 1, shelter: 2, signal: 3 } as const;
export type LightKind = (typeof LIGHT_KIND)[keyof typeof LIGHT_KIND];

export interface LightSite {
  kind: LightKind;
  x: number;
  y: number;
  z: number;
  /** 0 the orange light of an old sodium lamp, 1 white. */
  white: number;
}

interface SitePart {
  material: string;
  positions: Float32Array;
  indices: ArrayLike<number>;
}

/** Corners closer than this are the same corner: steps per metre. */
const WELD_STEPS = 50;
/** The amber lens of a traffic light is the one that works at night: it blinks. */
const KIND_OF: Readonly<Record<string, LightKind>> = {
  shop_sign: LIGHT_KIND.shop,
  bus_shelter: LIGHT_KIND.shelter,
  traffic_amber: LIGHT_KIND.signal,
};
/** Lights of one kind closer than this are one light, m: faces of a box, halves of a board. */
const SAME_LIGHT_M: Readonly<Record<LightKind, number>> = { 0: 1.5, 1: 2.5, 2: 5, 3: 0.12 };

const WHITE_OF_KIND: Readonly<Record<LightKind, number>> = { 0: 1, 1: 0.55, 2: 0.8, 3: 0 };

type Box = [number, number, number, number, number, number];

/** Boxes of the connected pieces of a small mesh: x0, y0, z0, x1, y1, z1. */
export function pieceBoxes({ positions, indices }: Omit<SitePart, 'material'>): Box[] {
  const parent: number[] = [];
  const known = new Map<string, number>();
  const root = (start: number): number => {
    let i = start;
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  const corner = (vertex: number): number => {
    const at = vertex * 3;
    const key = [0, 1, 2].map(k => Math.round(positions[at + k]! * WELD_STEPS)).join();
    let id = known.get(key);
    if (id === undefined) {
      id = parent.length;
      known.set(key, id);
      parent.push(id);
    }
    return id;
  };
  const corners = Array.from(indices as ArrayLike<number>, corner);
  for (let t = 0; t + 2 < corners.length; t += 3) {
    parent[root(corners[t + 1]!)] = root(corners[t]!);
    parent[root(corners[t + 2]!)] = root(corners[t]!);
  }
  const boxes = new Map<number, Box>();
  corners.forEach((id, i) => {
    const piece = root(id);
    let box = boxes.get(piece);
    if (!box)
      boxes.set(piece, (box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let k = 0; k < 3; k++) {
      const v = positions[indices[i]! * 3 + k]!;
      box[k] = Math.min(box[k]!, v);
      box[k + 3] = Math.max(box[k + 3]!, v);
    }
  });
  return [...boxes.values()];
}

/** A post is thinner than this and higher than that, m; its lamp hangs a little below the top. */
const POST = { widest: 1, lowest: 6, lampBelowTop: 0.4 } as const;
/** Map packages with lamp heads on their poles have at least this many heads per pole. */
const HEADS_PER_POLE = 0.7;
/** Reach of the arm of a lamp that hangs on a pole, m. */
const ARM_M = 3;
/** Posts of their own are younger than the poles along the streets, and so are their lamps. */
const WHITE_OF_POST = 1;
const WHITE_ON_POLE = 0;

/**
 * Some packages have a lamp on every tenth pole at most, and the streets lie in the dark.
 * There the concrete poles along the main streets carry a lamp each, as in the real town.
 */
function lampsOnPoles(poles: readonly Box[], heads: readonly LightSite[]): LightSite[] {
  if (heads.length > poles.length * HEADS_PER_POLE) return [];
  return poles
    .map(([x0, , z0, x1, y1, z1]) => ({
      kind: LIGHT_KIND.lamp,
      x: (x0 + x1) / 2,
      y: y1 - POST.lampBelowTop,
      z: (z0 + z1) / 2,
      white: WHITE_ON_POLE,
    }))
    .filter(pole => heads.every(head => Math.hypot(head.x - pole.x, head.z - pole.z) > 12));
}

const polesOf = (parts: readonly SitePart[]): Box[] =>
  parts
    .filter(({ material }) => material === 'pole_concrete')
    .flatMap(pieceBoxes)
    .filter(
      ([x0, y0, z0, x1, y1, z1]) =>
        x1 - x0 < POST.widest && z1 - z0 < POST.widest && y1 - y0 > POST.lowest,
    );

/** Every light of a tile once. */
export function findLights(parts: readonly SitePart[]): LightSite[] {
  const poles = polesOf(parts);
  const heads = parts
    .filter(({ material }) => material === 'lamp_head')
    .flatMap(({ positions }) => lampHeads(positions))
    .map((head): LightSite => {
      const onPole = poles.some(([x0, , z0]) => Math.hypot(head.x - x0, head.z - z0) < ARM_M);
      return { kind: LIGHT_KIND.lamp, ...head, white: onPole ? WHITE_ON_POLE : WHITE_OF_POST };
    });
  return [...heads, ...lampsOnPoles(poles, heads), ...smallLights(parts)];
}

function smallLights(parts: readonly SitePart[]): LightSite[] {
  const lights: LightSite[] = [];
  // The largest pieces first: a small one beside them is a part of the same light.
  const pieces = parts
    .flatMap(part => {
      const kind = KIND_OF[part.material];
      return kind === undefined ? [] : pieceBoxes(part).map(box => ({ kind, box }));
    })
    .sort((a, b) => extent(b.box) - extent(a.box));
  for (const { kind, box } of pieces) {
    const [x, y, z] = [0, 1, 2].map(k => (box[k]! + box[k + 3]!) / 2) as [number, number, number];
    const near = lights.some(
      o => o.kind === kind && Math.hypot(o.x - x, o.y - y, o.z - z) < SAME_LIGHT_M[kind],
    );
    if (!near) lights.push({ kind, x, y, z, white: WHITE_OF_KIND[kind] });
  }
  return lights;
}

const extent = (b: Box): number => Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
