// Turns the levels of a car model into the bytes the GPU reads and measures what the shaders must
// know about it: wheels, windows, lamps. Pure, runs in the worker.
import { PART_CLASS, WHEEL_KIND } from '../../traffic/car-parts';
import type { CarGeometryData } from '../../traffic/car-wheels';
import {
  CAR_VERTEX_BYTES,
  classOfByte,
  MODEL_TEXEL,
  PLACE_STEPS,
  PLAIN_TINT,
  ROW_FLOATS,
  WHEEL_CODE,
  WHEEL_SHIFT,
} from './car-format';

/** Triangles of one level inside the buffers of its model, in indices. */
export interface CarLevel {
  first: number;
  count: number;
  /** The windows lie behind this many indices; equal to `count` when they are not see-through. */
  solid: number;
}

export interface PackedCar {
  id: string;
  levels: CarLevel[];
  vertices: Uint8Array<ArrayBuffer>;
  /** Clockwise from outside, counted from the first vertex of the model. */
  indices: Uint32Array<ArrayBuffer>;
  /** Row of the model (MODEL_TEXEL), without the place of its picture. */
  row: Float32Array<ArrayBuffer>;
}

export interface CarSize {
  length: number;
  width: number;
  height: number;
}

interface Box {
  min: [number, number, number];
  max: [number, number, number];
  count: number;
}
const emptyBox = (): Box => ({
  min: [Infinity, Infinity, Infinity],
  max: [-Infinity, -Infinity, -Infinity],
  count: 0,
});

/** Tint of glass in the models: its brightness is baked shade (GLASS_TINT of car-paint-shader.ts). */
const GLASS_TINT = 0.055;
/** Baked shade leaves open sheet a little darker than white. */
const OPEN_GAIN = 1.25;
/** Fewer window corners than this are a painted picture of windows, not windows. */
const LEAST_GLASS = 12;
/** Glass below this share of the height covers lamps, not people. */
const LOWEST_WINDOW = 0.42;
const HALF_TYRE_M = 0.09;
/** Rows of seats by the length of the cabin, m. */
const SEAT_ROW_M = 1.15;

function grow(box: Box, positions: ArrayLike<number>, at: number, mirror = false): void {
  for (let k = 0; k < 3; k++) {
    const value = k === 0 && mirror ? Math.abs(positions[at]!) : positions[at + k]!;
    if (value < box.min[k]!) box.min[k] = value;
    if (value > box.max[k]!) box.max[k] = value;
  }
  box.count++;
}

/** Octahedral normal, −1…1. */
function octahedral(x: number, y: number, z: number): [number, number] {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  const [a, b] = [x / sum, z / sum];
  if (y >= 0) return [a, b];
  return [(1 - Math.abs(b)) * (a < 0 ? -1 : 1), (1 - Math.abs(a)) * (b < 0 ? -1 : 1)];
}

function wheelCode(wheels: ArrayLike<number> | null, vertex: number): number {
  const kind = wheels ? wheels[vertex * 4 + 3]! : WHEEL_KIND.none;
  if (kind === WHEEL_KIND.none) return WHEEL_CODE.none;
  const right = wheels![vertex * 4]! > 0;
  if (kind === WHEEL_KIND.front) return right ? WHEEL_CODE.frontRight : WHEEL_CODE.frontLeft;
  return right ? WHEEL_CODE.rearRight : WHEEL_CODE.rearLeft;
}

/** Windows last, so that they can be drawn on their own; returns how many indices come before. */
function sortGlass(indices: ArrayLike<number>, isGlass: (vertex: number) => boolean) {
  const sorted = new Uint32Array(indices.length);
  let at = 0;
  let solid = 0;
  for (const glass of [false, true]) {
    for (let i = 0; i < indices.length; i += 3) {
      if (isGlass(indices[i]!) !== glass) continue;
      for (let k = 0; k < 3; k++) sorted[at++] = indices[i + k]!;
    }
    if (!glass) solid = at;
  }
  return { sorted, solid };
}

interface Measures {
  glass: Box;
  frontLamp: Box;
  rearLamp: Box;
  plates: [front: Box, rear: Box];
}

function measure({ positions, colours }: CarGeometryData, { height }: CarSize): Measures {
  const out: Measures = {
    glass: emptyBox(),
    frontLamp: emptyBox(),
    rearLamp: emptyBox(),
    plates: [emptyBox(), emptyBox()],
  };
  for (let v = 0; v < positions.length / 3; v++) {
    const part = classOfByte(colours[v * 4 + 3]!);
    const rear = positions[v * 3 + 2]! > 0;
    const high = positions[v * 3 + 1]! > height * LOWEST_WINDOW;
    if (part === PART_CLASS.glass && high) grow(out.glass, positions, v * 3, true);
    else if (part === PART_CLASS.plate) grow(out.plates[rear ? 1 : 0], positions, v * 3);
    // Repeaters on the sides carry the same class: only the ends of the car count.
    else if (part === PART_CLASS.frontLamp && !rear) grow(out.frontLamp, positions, v * 3, true);
    else if (part === PART_CLASS.rearLamp && rear) grow(out.rearLamp, positions, v * 3, true);
  }
  return out;
}

/** The lamp of a model without lamp corners sits where most cars have it. */
function lampBox(box: Box, size: CarSize, end: number): Box {
  if (box.count > 2) return box;
  const [x, y, z] = [size.width * 0.37, size.height * 0.36, (size.length / 2) * end];
  return { min: [x - 0.12, y - 0.07, z - 0.02], max: [x + 0.12, y + 0.07, z + 0.02], count: 4 };
}

function modelRow(
  { glass, frontLamp, rearLamp }: Measures,
  size: CarSize,
  wheels: Float32Array | null,
  radiusAt: (kind: number) => number,
): Float32Array<ArrayBuffer> {
  const row = new Float32Array(ROW_FLOATS);
  const put = (texel: number, ...values: number[]): void => row.set(values, texel * 4);
  for (let v = 0; wheels && v < wheels.length; v += 4) {
    const kind = wheels[v + 3]!;
    if (kind === WHEEL_KIND.none || wheels[v]! < 0) continue;
    const texel = kind === WHEEL_KIND.front ? MODEL_TEXEL.frontWheel : MODEL_TEXEL.rearWheel;
    if (row[texel * 4 + 1] === 0) put(texel, wheels[v]!, radiusAt(kind), wheels[v + 2]!);
  }
  const { width, height, length } = size;
  // The dark place under the car reaches to the outside of its tyres.
  const tyres = Math.max(row[MODEL_TEXEL.frontWheel * 4]!, row[MODEL_TEXEL.rearWheel * 4]!);
  row[MODEL_TEXEL.frontWheel * 4 + 3] = Math.max(width / 2, tyres + HALF_TYRE_M);
  const real = glass.count >= LEAST_GLASS;
  const [low, high] = real ? [glass.min[1]!, glass.max[1]!] : [height * 0.5, height * 0.9];
  const [front, back] = real
    ? [glass.min[2]!, glass.max[2]!]
    : [length * -0.5 + 0.12, length * 0.5 - 0.12];
  const side = real ? glass.max[0]! : width / 2 - 0.06;
  const rows = Math.max(2, Math.round((back - front) / SEAT_ROW_M));
  put(MODEL_TEXEL.cabinMin, -side, low, front, rows);
  put(MODEL_TEXEL.cabinMax, side, high, back, -1);
  const lamps = [lampBox(frontLamp, size, -1), lampBox(rearLamp, size, 1)] as const;
  lamps.forEach(({ min, max }, i) => {
    const middle = [0, 1, 2].map(k => (min[k]! + max[k]!) / 2);
    // The lens is on the outside of the car, not in the middle of the lamp.
    middle[2] = i === 0 ? min[2] : max[2];
    const texel = i === 0 ? MODEL_TEXEL.frontLamp : MODEL_TEXEL.rearLamp;
    put(texel, ...middle, Math.max((max[0] - min[0]) / 2, 0.03));
  });
  const halfHeight = ({ min, max }: Box): number => Math.max((max[1] - min[1]) / 2, 0.03);
  put(MODEL_TEXEL.sizes, halfHeight(lamps[0]), halfHeight(lamps[1]), height, length / 2);
  return row;
}

export interface PackOptions {
  id: string;
  size: CarSize;
  /** Radius of the wheels, m, by WHEEL_KIND. */
  wheelRadius: (kind: number) => number;
}

/** `levels`: finest first. */
export function packCar(levels: readonly CarGeometryData[], options: PackOptions): PackedCar {
  const vertexCount = levels.reduce((n, { positions }) => n + positions.length / 3, 0);
  const vertices = new Uint8Array(vertexCount * CAR_VERTEX_BYTES);
  const shorts = new Int16Array(vertices.buffer);
  const words = new Uint16Array(vertices.buffer);
  const indices = new Uint32Array(levels.reduce((n, level) => n + level.indices.length, 0));
  const measures = measure(levels[0]!, options.size);
  const out: CarLevel[] = [];
  let base = 0;
  let first = 0;
  for (const level of levels) {
    const { positions, normals, uvs, colours, wheels } = level;
    const { plates } = level === levels[0] ? measures : measure(level, options.size);
    const count = positions.length / 3;
    let open = false;
    for (let v = 0; v < count; v++) {
      const part = classOfByte(colours[v * 4 + 3]!);
      if (part === PART_CLASS.interior) open = true;
      const [x, y, z] = [positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!];
      const at = ((base + v) * CAR_VERTEX_BYTES) / 2;
      shorts[at] = Math.round(x * PLACE_STEPS);
      shorts[at + 1] = Math.round(y * PLACE_STEPS);
      shorts[at + 2] = Math.round(z * PLACE_STEPS);
      const wheel = wheelCode(wheels, v);
      const plain = uvs && uvs[v * 2] === -1 && uvs[v * 2 + 1] === -1;
      shorts[at + 3] = part | (wheel << WHEEL_SHIFT) | (plain ? PLAIN_TINT : 0);
      const normal = octahedral(normals[v * 3]!, normals[v * 3 + 1]!, normals[v * 3 + 2]!);
      shorts[at + 4] = Math.round(normal[0] * 32767);
      shorts[at + 5] = Math.round(normal[1] * 32767);
      let u = uvs ? uvs[v * 2]! : 0;
      let w = uvs ? uvs[v * 2 + 1]! : 0;
      if (part === PART_CLASS.plate) {
        // Plates have a picture of their own, laid over them as the reader sees them.
        const { min, max } = plates[z > 0 ? 1 : 0];
        const across = (x - min[0]) / Math.max(max[0] - min[0], 1e-3);
        u = z > 0 ? across : 1 - across;
        w = (max[1] - y) / Math.max(max[1] - min[1], 1e-3);
      }
      words[at + 6] = Math.round(Math.min(1, Math.max(0, u)) * 65535);
      words[at + 7] = Math.round(Math.min(1, Math.max(0, w)) * 65535);
      const bytes = at * 2 + 16;
      const rgb = [colours[v * 4]!, colours[v * 4 + 1]!, colours[v * 4 + 2]!];
      const gain = part === PART_CLASS.glass ? 1 / GLASS_TINT : OPEN_GAIN;
      const shade = wheel === WHEEL_CODE.none ? (Math.max(...rgb) / 255) * gain : 1;
      vertices.set(rgb, bytes);
      vertices[bytes + 3] = Math.round(Math.min(1, shade) * 255);
    }
    const isGlass = (v: number): boolean =>
      open && classOfByte(colours[v * 4 + 3]!) === PART_CLASS.glass;
    const { sorted, solid } = sortGlass(level.indices, isGlass);
    for (let i = 0; i < sorted.length; i++) indices[first + i] = sorted[i]! + base;
    out.push({ first, count: sorted.length, solid });
    base += count;
    first += sorted.length;
  }
  const row = modelRow(measures, options.size, levels[0]!.wheels, options.wheelRadius);
  return { id: options.id, levels: out, vertices, indices, row };
}
