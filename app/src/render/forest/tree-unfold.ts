// Makes the triangles of the tree library out of its compact form: rings of limbs and leaf cards.
// The same arithmetic stands in `tools/trees/mesh.py` (tube) and `foliage.py` (draw).
import {
  CARD_BYTES,
  frameOf,
  RING_BYTES,
  TREE_BARK_UV,
  TREE_UNITS_PER_METRE,
  TREE_VERTEX_BYTES,
  TUBE_BYTES,
  type CellFrame,
  type LeafCell,
  type RecordCounts,
  type TreeRecords,
} from './tree-records';

/** Metres one repeat of a bark covers, by layer. */
const BARK_METRES = [1.6, 1.8, 1.4, 1.2, 1.6];
const BARK_UV_LIMIT = 15.9;
const RADIUS_STEPS = 8192;
const FLARE_HEIGHT = 0.22;
/** Share of a card's length it is bent by, and how much it is lit as part of the round crown. */
const NEAR_CARD = { bend: 0.18, soft: 0.7 };
const COARSE_CARD = { bend: 0.22, soft: 0.8 };
/** How much more the tip of a card swings than its stalk. */
const CARD_SWAY = 0.25;
/** How far the four corners are bent off the plane of the card, in parts of the bend. */
const CORNER_LIFT = [-0.5, 0.5, 0.2, -1];
/** How much the normals of a card spread from its middle. */
const CARD_ROUND = 0.35;
const TURN = 2 * Math.PI;

/** A direction out of two signed bytes (octahedron around y), written to `to`. */
function direction(a: number, b: number, to: Float64Array): void {
  const x = a / 127;
  const z = b / 127;
  const y = 1 - Math.abs(x) - Math.abs(z);
  const t = Math.max(-y, 0);
  const dx = x - (x >= 0 ? t : -t);
  const dz = z - (z >= 0 ? t : -t);
  const k = 1 / Math.sqrt(dx * dx + y * y + dz * dz);
  to[0] = dx * k;
  to[1] = y * k;
  to[2] = dz * k;
}

/**
 * Writes vertices and indices one behind the other into buffers of the right size. It runs over a
 * quarter of a million cards while the game loads: the loops make no objects.
 */
export class TreeUnfolder {
  readonly vertices: Uint8Array;
  readonly indices: Uint32Array;
  vertexCount = 0;
  indexCount = 0;
  private readonly signed: Int16Array;
  private readonly unsigned: Uint16Array;
  private readonly words: Uint32Array;
  private readonly frames: CellFrame[];
  /** Directions and corners of the card at hand. */
  private readonly y = new Float64Array(3);
  private readonly out = new Float64Array(3);
  private readonly corners = new Float64Array(12);
  private tube = 0;
  private ring = 0;
  private card = 0;

  constructor(vertexCount: number, indexCount: number, cells: readonly LeafCell[]) {
    this.vertices = new Uint8Array(vertexCount * TREE_VERTEX_BYTES);
    this.signed = new Int16Array(this.vertices.buffer);
    this.unsigned = new Uint16Array(this.vertices.buffer);
    this.words = new Uint32Array(this.vertices.buffer);
    this.indices = new Uint32Array(indexCount);
    this.frames = cells.map(frameOf);
  }

  /** Begins another file of records. */
  begin(): void {
    this.tube = this.ring = this.card = 0;
  }

  /** Unfolds the next level of the file; returns its range of indices. */
  level(
    records: TreeRecords,
    counts: RecordCounts,
    near: boolean,
  ): { first: number; count: number } {
    const first = this.indexCount;
    const { tubes, rings, cards } = records;
    const ringView = new DataView(rings.buffer, rings.byteOffset, rings.byteLength);
    const cardView = new DataView(cards.buffer, cards.byteOffset, cards.byteLength);
    const { bend, soft } = near ? NEAR_CARD : COARSE_CARD;
    for (let i = 0; i < counts.tubes; i++) this.addTube(tubes, this.tube++ * TUBE_BYTES, ringView);
    for (let i = 0; i < counts.cards; i++)
      this.addCard(cardView, this.card++ * CARD_BYTES, bend, soft);
    return { first, count: this.indexCount - first };
  }

  /** `look`: layer, kind, tint, light shining through, a byte each from the lowest. */
  private vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    sway: number,
    phase: number,
    open: number,
    look: number,
  ): void {
    const at = this.vertexCount++ * TREE_VERTEX_BYTES;
    const half = at / 2;
    const k = 127 / Math.max(Math.sqrt(nx * nx + ny * ny + nz * nz), 1e-9);
    this.signed[half] = Math.round(x * TREE_UNITS_PER_METRE);
    this.signed[half + 1] = Math.round(y * TREE_UNITS_PER_METRE);
    this.signed[half + 2] = Math.round(z * TREE_UNITS_PER_METRE);
    this.vertices[at + 6] = sway;
    this.vertices[at + 7] = phase;
    this.vertices[at + 8] = Math.round(nx * k);
    this.vertices[at + 9] = Math.round(ny * k);
    this.vertices[at + 10] = Math.round(nz * k);
    this.vertices[at + 11] = Math.round((open * 127) / 255);
    this.unsigned[half + 6] = u;
    this.unsigned[half + 7] = v;
    this.words[at / 4 + 4] = look;
  }

  private triangle(a: number, b: number, c: number): void {
    this.indices[this.indexCount++] = a;
    this.indices[this.indexCount++] = b;
    this.indices[this.indexCount++] = c;
  }

  private addTube(heads: Uint8Array, from: number, rings: DataView): void {
    const count = heads[from]!;
    const sides = heads[from + 1]!;
    const bark = heads[from + 2]!;
    const look = bark | (heads[from + 3]! << 16);
    const phase = heads[from + 4]!;
    const flare = (heads[from + 5]! / 255) * 2;
    const seed = (heads[from + 6]! / 255) * TURN;
    const start = heads[from + 7]! / 255;
    const at = this.ring * RING_BYTES;
    this.ring += count;
    const place = (i: number, k: number): number =>
      rings.getInt16(at + i * RING_BYTES + k * 2, true) / TREE_UNITS_PER_METRE;
    const metres = BARK_METRES[bark]!;
    const radius0 = rings.getUint16(at + 6, true) / RADIUS_STEPS;
    const around = Math.max(1, Math.floor((TURN * radius0) / metres + 0.5));
    // `a`: a side of the limb, handed on from ring to ring so that the bark never twists.
    let [ax, ay, az] = [0, 0, 0];
    let way = 0;
    const base = this.vertexCount;
    for (let i = 0; i < count; i++) {
      const ring = at + i * RING_BYTES;
      const px = place(i, 0);
      const py = place(i, 1);
      const pz = place(i, 2);
      const before = Math.max(i - 1, 0);
      const after = Math.min(i + 1, count - 1);
      if (i > 0)
        way += Math.hypot(px - place(before, 0), py - place(before, 1), pz - place(before, 2));
      let dx = place(after, 0) - place(before, 0);
      let dy = place(after, 1) - place(before, 1);
      let dz = place(after, 2) - place(before, 2);
      let k = 1 / Math.max(Math.hypot(dx, dy, dz), 1e-9);
      dx *= k;
      dy *= k;
      dz *= k;
      if (i === 0) {
        ax = dy * 0.94 - dz * 0.12;
        ay = dz * 0.31 - dx * 0.94;
        az = dx * 0.12 - dy * 0.31;
      }
      const lean = ax * dx + ay * dy + az * dz;
      ax -= dx * lean;
      ay -= dy * lean;
      az -= dz * lean;
      k = 1 / Math.max(Math.hypot(ax, ay, az), 1e-9);
      ax *= k;
      ay *= k;
      az *= k;
      const bx = ay * dz - az * dy;
      const by = az * dx - ax * dz;
      const bz = ax * dy - ay * dx;
      const radius = rings.getUint16(ring + 6, true) / RADIUS_STEPS;
      const foot = flare ? Math.exp(-Math.max(py, 0) / FLARE_HEIGHT) * flare : 0;
      const v = Math.round(Math.min(start + way / metres, BARK_UV_LIMIT) * TREE_BARK_UV);
      for (let j = 0; j <= sides; j++) {
        const turn = (j / sides) * TURN;
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const nx = c * ax + s * bx;
        const ny = c * ay + s * by;
        const nz = c * az + s * bz;
        let r = radius;
        if (foot > 0) {
          const roots = 0.45 * Math.cos(turn * 4 + seed) + 0.2 * Math.cos(turn * 3 + 2 * seed);
          r *= 1 + foot * (0.55 + roots);
        }
        const u = Math.round(Math.min((j / sides) * around, BARK_UV_LIMIT) * TREE_BARK_UV);
        const sway = rings.getUint8(ring + 8);
        const open = rings.getUint8(ring + 9);
        this.vertex(
          px + nx * r,
          py + ny * r,
          pz + nz * r,
          nx,
          ny,
          nz,
          u,
          v,
          sway,
          phase,
          open,
          look,
        );
      }
    }
    for (let i = 0; i + 1 < count; i++)
      for (let j = 0; j < sides; j++) {
        const a = base + i * (sides + 1) + j;
        const b = a + sides + 1;
        this.triangle(a, b, a + 1);
        this.triangle(a + 1, b, b + 1);
      }
  }

  private addCard(rows: DataView, at: number, bend: number, soft: number): void {
    const { y, out, corners } = this;
    direction(rows.getInt8(at + 6), rows.getInt8(at + 7), y);
    direction(rows.getInt8(at + 8), rows.getInt8(at + 9), out);
    const yx = y[0]!;
    const yy = y[1]!;
    const yz = y[2]!;
    const spin = (rows.getUint8(at + 10) / 256) * TURN;
    const frame = this.frames[rows.getUint8(at + 11)]!;
    // A fixed direction square to y, the third one, and the face z turned between them.
    const lies = Math.abs(yy) < 0.9;
    const k = 1 / Math.max(lies ? Math.hypot(yz, yx) : Math.hypot(yz, yy), 1e-9);
    const ax = lies ? -yz * k : 0;
    const ay = lies ? 0 : yz * k;
    const az = lies ? yx * k : -yy * k;
    const c = Math.cos(spin);
    const s = Math.sin(spin);
    const zx = ax * c + (yy * az - yz * ay) * s;
    const zy = ay * c + (yz * ax - yx * az) * s;
    const zz = az * c + (yx * ay - yy * ax) * s;
    const xx = yy * zz - yz * zy;
    const xy = yz * zx - yx * zz;
    const xz = yx * zy - yy * zx;
    const scale = rows.getUint8(at + 12);
    const size = Math.max((frame.head - frame.foot) * scale, 1e-3);
    let [mx, my, mz, farthest] = [0, 0, 0, 1e-6];
    for (let i = 0; i < 4; i++) {
      const across = (i % 2 ? frame.right : frame.left) * scale;
      const along = (i < 2 ? frame.foot : frame.head) * scale;
      const lift = CORNER_LIFT[i]! * bend * size;
      const px = xx * across + yx * along + zx * lift;
      const py = xy * across + yy * along + zy * lift;
      const pz = xz * across + yz * along + zz * lift;
      corners[i * 3] = px;
      corners[i * 3 + 1] = py;
      corners[i * 3 + 2] = pz;
      mx += px / 4;
      my += py / 4;
      mz += pz / 4;
      farthest = Math.max(farthest, Math.sqrt(px * px + py * py + pz * pz));
    }
    const turned = zx * out[0]! + zy * out[1]! + zz * out[2]! < -1e-6;
    const face = (turned ? -1 : 1) * (1 - soft);
    const round = CARD_ROUND / size;
    const bx = rows.getInt16(at, true) / TREE_UNITS_PER_METRE;
    const by = rows.getInt16(at + 2, true) / TREE_UNITS_PER_METRE;
    const bz = rows.getInt16(at + 4, true) / TREE_UNITS_PER_METRE;
    const look = frame.look | (rows.getUint8(at + 15) << 16);
    const phase = rows.getUint8(at + 14);
    const first = this.vertexCount;
    for (let i = 0; i < 4; i++) {
      const px = corners[i * 3]!;
      const py = corners[i * 3 + 1]!;
      const pz = corners[i * 3 + 2]!;
      const far = Math.sqrt(px * px + py * py + pz * pz) / farthest;
      this.vertex(
        bx + px,
        by + py,
        bz + pz,
        out[0]! * soft + zx * face + (px - mx) * round,
        out[1]! * soft + zy * face + (py - my) * round,
        out[2]! * soft + zz * face + (pz - mz) * round,
        frame.u[i % 2]!,
        frame.v[i >> 1]!,
        Math.min(Math.round(rows.getUint8(at + 13) + 255 * CARD_SWAY * far), 255),
        phase,
        rows.getUint8(at + 16 + i),
        look,
      );
    }
    this.triangle(first, first + 1, first + 2);
    this.triangle(first + 2, first + 1, first + 3);
  }
}
