// Between the bytes of a page and the shards of the destruction: reads a thing out of the copy its
// tile keeps, and writes the corners of a flying body. Pure.
import type { Shard } from '../../../destruction/prop-stage';
import { VERTEX } from '../../../destruction/shards';
import { LOOK_KIND } from '../look-kinds';
import { lookRule } from '../look-rules';
import {
  LOOSE,
  LOOSE_BYTES,
  LOOSE_FLOATS,
  LOOSE_STEPS,
  LOOSE_WORDS,
  foldNormal,
  looseStep,
  unfoldNormal,
} from '../loose-format';
import type { PageLook } from '../page-format';
import type { PageProp } from './page-prop-index';

/** What a shard is drawn with. */
export interface LooseLook {
  readonly look: PageLook;
  /** The flags byte of a page vertex: its switch in the layers menu. */
  readonly flags: number;
}

/** A surface this level gets its scan from above (page-vertex.ts). */
const LEVEL = 0.75;

/** Its picture keeps the coordinates of the model; a scan is laid on the world in metres. */
const keepsUv = (look: PageLook): boolean => {
  const { kind, ownUv } = lookRule(look);
  return kind === LOOK_KIND.picture || ownUv === true;
};

/**
 * One shard per look and part, in the world. The four numbers after the texture coordinates are
 * ambient, height above the ground, seed and wear, each 0..1. Scans become coordinates in metres,
 * in the place they have on the standing thing: so they stay on the piece when it turns.
 */
export function readShards({ tile, number, box, minY }: PageProp): Shard[] {
  const { props, looks, middleX, middleZ } = tile;
  const first = props.cornerStarts[number]!;
  const words = new Int16Array(props.corners);
  const rows = new Uint16Array(props.corners);
  const signed = new Int8Array(props.corners);
  const bytes = new Uint8Array(props.corners);
  const floats = new Float32Array(props.corners);
  const shards = new Map<number, Shard & { own: boolean }>();
  for (let i = props.indexStarts[number]!; i < props.indexStarts[number + 1]!; i++) {
    const c = first + props.indices[i]!;
    const b = c * LOOSE_BYTES;
    const row = rows[c * LOOSE_WORDS + LOOSE.look / 2]!;
    const flags = bytes[b + LOOSE.flags]!;
    const id = (row * 256 + flags) * 256 + bytes[b + LOOSE.part]!;
    let shard = shards.get(id);
    if (!shard) {
      const look = looks[row]!;
      const of: LooseLook = { look, flags };
      shards.set(id, (shard = { of, vertices: [], own: keepsUv(look) }));
    }
    const x = words[c * LOOSE_WORDS]! / LOOSE_STEPS + box.cx;
    const y = words[c * LOOSE_WORDS + 1]! / LOOSE_STEPS + minY;
    const z = words[c * LOOSE_WORDS + 2]! / LOOSE_STEPS + box.cz;
    const [nx, ny, nz] = unfoldNormal(signed[b + LOOSE.normal]!, signed[b + LOOSE.normal + 1]!);
    let u = floats[c * LOOSE_FLOATS + LOOSE.uv / 4]!;
    let v = floats[c * LOOSE_FLOATS + LOOSE.uv / 4 + 1]!;
    if (!shard.own) {
      const flat = Math.hypot(nx, nz) || 1;
      const level = Math.abs(ny) > LEVEL;
      u = level ? x : ((x - middleX) * nz - (z - middleZ) * nx) / flat;
      v = level ? z : -y;
    }
    shard.vertices.push(
      x,
      y,
      z,
      nx,
      ny,
      nz,
      u,
      v,
      bytes[b + LOOSE.ambient]! / 255,
      bytes[b + LOOSE.foot]! / 255,
      bytes[b + LOOSE.seed]! / 255,
      bytes[b + LOOSE.wear]! / 255,
    );
  }
  return [...shards.values()];
}

/** Where the corners of a body go: the two runs of a page vertex, as views of one memory. */
export interface LooseWriter {
  readonly places: Int16Array;
  readonly surface: ArrayBuffer;
}

/**
 * Writes corners in body axes from corner `at` on. `row`: row of the look; `body`: number of the
 * flying body.
 */
export function writeLoose(
  { places, surface }: LooseWriter,
  at: number,
  vertices: Float32Array,
  row: number,
  flags: number,
  body: number,
): void {
  const rows = new Uint16Array(places.buffer);
  const signed = new Int8Array(surface);
  const bytes = new Uint8Array(surface);
  const floats = new Float32Array(surface);
  const head = LOOSE.normal;
  const size = LOOSE_BYTES - head;
  for (let v = 0, c = at; v < vertices.length; v += VERTEX, c++) {
    for (let k = 0; k < 3; k++) places[c * 4 + k] = looseStep(vertices[v + k]!);
    rows[c * 4 + 3] = row;
    const b = c * size - head;
    foldNormal(vertices[v + 3]!, vertices[v + 4]!, vertices[v + 5]!, signed, b + LOOSE.normal);
    floats[(b + LOOSE.uv) / 4] = vertices[v + 6]!;
    floats[(b + LOOSE.uv) / 4 + 1] = vertices[v + 7]!;
    bytes[b + LOOSE.ambient] = Math.round(vertices[v + 8]! * 255);
    bytes[b + LOOSE.foot] = Math.round(vertices[v + 9]! * 255);
    bytes[b + LOOSE.seed] = Math.round(vertices[v + 10]! * 255);
    bytes[b + LOOSE.wear] = Math.round(vertices[v + 11]! * 255);
    bytes[b + LOOSE.flags] = flags;
    bytes[b + LOOSE.part] = body;
  }
}
