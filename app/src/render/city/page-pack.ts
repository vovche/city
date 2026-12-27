// Packs the triangles of one tile into a page: one vertex buffer, one index buffer and a short
// list of ranges. Pure, runs in the worker. The layout is described in page-format.ts.
import { createGroundGrid } from './ground-grid';
import { bucketOf, groundLevel } from './page-classify';
import {
  BUCKET,
  FOOT_STEP_M,
  HEIGHT_STEPS,
  KEY_FRAME_BITS,
  MAX_LOOKS,
  MAX_STEP,
  POSITION_BYTES,
  SURFACE_BYTES,
  type CityPage,
} from './page-format';
import { createFrames, type PageFrames } from './page-frames';
import { planMembers, type PageMember } from './page-members';
import { orderTriangles, type PageOrder } from './page-order';
import { NO_PROPS } from './page-props';
import type { TileSource } from './page-source';
import type { ThingPlan } from './page-things';

const NO_FRAME = 255;

export interface PackOptions {
  id: string;
  variant: 'near' | 'far';
  /** Keep architectural detail off the low quality path, including the tile transfer. */
  trim?: boolean;
  bounds: readonly [number, number, number, number];
}

/** Which vertex of which member every vertex of the page copies. */
interface Copies {
  count: number;
  member: Uint16Array;
  vertex: Uint32Array;
  frame: Uint8Array;
  seed: Uint8Array;
  indices: Uint32Array;
}

/** A vertex is copied once per frame that uses it. */
function copyVertices(members: readonly PageMember[], sorted: PageOrder): Copies {
  const { order, frames, triangles } = sorted;
  const corners = order.length * 3;
  const out: Copies = {
    count: 0,
    member: new Uint16Array(corners),
    vertex: new Uint32Array(corners),
    frame: new Uint8Array(corners),
    seed: new Uint8Array(corners),
    indices: new Uint32Array(corners),
  };
  const seen = members.map(({ part }) => ({
    frame: new Uint8Array(part.positions.length / 3).fill(NO_FRAME),
    place: new Uint32Array(part.positions.length / 3),
  }));
  let count = 0;
  for (let i = 0; i < order.length; i++) {
    const t = order[i]!;
    const m = triangles.member[t]!;
    const { part, pieces } = members[m]!;
    const { frame: lastFrame, place } = seen[m]!;
    const frame = frames[i]!;
    const first = triangles.first[t]!;
    for (let k = 0; k < 3; k++) {
      const v = part.indices[first + k]!;
      if (lastFrame[v] !== frame) {
        lastFrame[v] = frame;
        place[v] = count;
        out.member[count] = m;
        out.vertex[count] = v;
        out.frame[count] = frame;
        out.seed[count] = pieces ? pieces.seeds[first / 3]! : 0;
        count++;
      }
      out.indices[i * 3 + k] = place[v]!;
    }
  }
  out.count = count;
  return out;
}

const toStep = (metres: number, steps: number): number =>
  Math.max(-MAX_STEP, Math.min(MAX_STEP, Math.round(metres * steps)));

function writeVertices(
  members: readonly PageMember[],
  copies: Copies,
  frames: PageFrames,
  groundAt: (x: number, z: number) => number,
): ArrayBuffer {
  const { count } = copies;
  const buffer = new ArrayBuffer(count * (POSITION_BYTES + SURFACE_BYTES));
  const place = new Int16Array(buffer, 0, count * 4);
  const words = new Uint16Array(buffer, 0, count * 4);
  const bytes = new Uint8Array(buffer, count * POSITION_BYTES);
  const signed = new Int8Array(buffer, count * POSITION_BYTES);
  const floats = new Float32Array(buffer, count * POSITION_BYTES);
  for (let i = 0; i < count; i++) {
    const { part, flags, lies } = members[copies.member[i]!]!;
    const v = copies.vertex[i]!;
    const frame = copies.frame[i]!;
    const x = part.positions[v * 3]!;
    const y = part.positions[v * 3 + 1]!;
    const z = part.positions[v * 3 + 2]!;
    place[i * 4] = toStep(x - frames.x[frame]!, frames.steps[frame]!);
    place[i * 4 + 1] = toStep(y, HEIGHT_STEPS);
    place[i * 4 + 2] = toStep(z - frames.z[frame]!, frames.steps[frame]!);
    words[i * 4 + 3] = frame | (part.look << KEY_FRAME_BITS);

    // The normal as a point of a square: the upper half in the middle, the lower folded out.
    const up = lies && part.normals[v * 3 + 1]! < 0 ? -1 : 1;
    const nx = part.normals[v * 3]! * up;
    const ny = part.normals[v * 3 + 1]! * up;
    const nz = part.normals[v * 3 + 2]! * up;
    const length = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1;
    let ox = nx / length;
    let oz = nz / length;
    if (ny < 0) {
      const folded = (1 - Math.abs(oz)) * (ox < 0 ? -1 : 1);
      oz = (1 - Math.abs(ox)) * (oz < 0 ? -1 : 1);
      ox = folded;
    }
    const o = i * SURFACE_BYTES;
    signed[o] = Math.round(ox * 127);
    signed[o + 1] = Math.round(oz * 127);
    // Outside the terrain of the tile the height is unknown: such things count as standing.
    bytes[o + 2] = Math.max(0, Math.min(255, Math.round((y - groundAt(x, z)) / FOOT_STEP_M) || 0));
    bytes[o + 3] = part.ribbon ? part.ribbon[v]! : copies.seed[i]!;
    if (part.uv) {
      floats[o / 4 + 1] = part.uv[v * 2]!;
      floats[o / 4 + 2] = part.uv[v * 2 + 1]!;
    }
    bytes[o + 12] = part.ambient ? part.ambient[v]! : 255;
    bytes[o + 13] = flags;
  }
  return buffer;
}

/** Height of the bare ground of a tile, NaN where it has none. */
export const groundUnder = (
  { parts }: TileSource,
  bounds: PackOptions['bounds'],
): ((x: number, z: number) => number) =>
  createGroundGrid(
    parts.filter(
      ({ material }) => bucketOf(material) === BUCKET.ground && groundLevel(material) === 0,
    ),
    bounds,
  );

/** `groundAt`: the ground under a page that has no terrain of its own. */
export function packPage(
  source: TileSource,
  plan: ThingPlan,
  options: PackOptions,
  groundAt = groundUnder(source, options.bounds),
): CityPage {
  if (source.looks.length > MAX_LOOKS) throw new Error(`Too many materials in ${options.id}`);
  const { bounds } = options;
  const [x0, z0, x1, z1] = bounds;
  const midX = (x0 + x1) / 2;
  const midZ = (z0 + z1) / 2;
  const members = planMembers(source.parts, plan);
  let reach = 0;
  for (const { part } of members)
    for (let i = 0; i < part.positions.length; i += 3)
      reach = Math.max(
        reach,
        Math.abs(part.positions[i]! - midX),
        Math.abs(part.positions[i + 2]! - midZ),
      );
  const frames = createFrames(bounds, reach);
  const sorted = orderTriangles(members, frames, plan);
  const copies = copyVertices(members, sorted);
  const vertices = writeVertices(members, copies, frames, groundAt);
  const short = copies.count <= 0xffff;
  return {
    id: options.id,
    variant: options.variant,
    bounds,
    vertexCount: copies.count,
    vertices,
    indexBytes: short ? 2 : 4,
    indices: (short ? Uint16Array.from(copies.indices) : copies.indices).buffer as ArrayBuffer,
    fineSteps: frames.steps[0]!,
    frames: frames.words(),
    ranges: sorted.ranges,
    boxes: sorted.boxes,
    looks: source.looks,
    things: sorted.things,
    props: NO_PROPS,
  };
}
