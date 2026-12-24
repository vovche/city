// Packs the records of build.py into the files the game loads (src/render/forest/tree-format.ts), and
// checks that unfolding them gives the vertices the pictures were judged with.
//   bun tools/trees/pack.ts <work folder> <output folder>
// trees.bin holds the middle and low levels, trees-near.bin the near ones, which phones never load.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer';
import {
  decodeTrees,
  TREE_BARK_LAYERS,
  TREE_LEAF_LAYERS,
  type PackedPart,
  type PackedVariant,
  type TreesJson,
} from '../../src/render/forest/tree-format';
import {
  CARD_BYTES,
  RING_BYTES,
  TREE_VERTEX_BYTES,
  TUBE_BYTES,
  type LeafCell,
} from '../../src/render/forest/tree-records';

interface Grown {
  species: number;
  name: string;
  height: number;
  crown: number;
  reach: number[];
  whitewashed: boolean;
  pruned: boolean;
}

const LEVELS = 3;
/** Rounding on both sides may differ by this much: 1/512 m and bytes. */
const MOST_STEPS_APART = 3;
const [work, out] = process.argv.slice(2) as [string, string];
await MeshoptEncoder.ready;

/** Records of one file behind each other. */
class Part {
  private readonly records = {
    tubes: [] as Buffer[],
    rings: [] as Buffer[],
    cards: [] as Buffer[],
  };
  readonly plain: Buffer[] = [];
  private vertices = 0;
  private indices = 0;

  add(stem: string): [number, number, number] {
    const read = (kind: 'tubes' | 'rings' | 'cards', stride: number): number => {
      const bytes = readFileSync(`${stem}.${kind}`);
      this.records[kind].push(bytes);
      return bytes.length / stride;
    };
    this.plain.push(readFileSync(`${stem}.vtx`));
    this.vertices += this.plain.at(-1)!.length / TREE_VERTEX_BYTES;
    this.indices += readFileSync(`${stem}.idx`).length / 4;
    return [read('tubes', TUBE_BYTES), read('rings', RING_BYTES), read('cards', CARD_BYTES)];
  }

  write(file: string): PackedPart {
    const packed: Uint8Array[] = [];
    const pack = (rows: Buffer[], stride: number): [number, number] => {
      const all = Buffer.concat(rows);
      const count = all.length / stride;
      packed.push(MeshoptEncoder.encodeVertexBuffer(all, count, stride));
      return [packed.at(-1)!.length, count];
    };
    const part = {
      file,
      vertices: this.vertices,
      indices: this.indices,
      tubes: pack(this.records.tubes, TUBE_BYTES),
      rings: pack(this.records.rings, RING_BYTES),
      cards: pack(this.records.cards, CARD_BYTES),
    };
    writeFileSync(join(out, file), Buffer.concat(packed));
    return part;
  }
}

/** Largest difference between the unfolded vertices and those of build.py, in steps. */
function apart(ours: Uint8Array, theirs: Buffer): number {
  if (ours.length !== theirs.length) throw new Error('The vertices do not match in number');
  const a = new DataView(ours.buffer, ours.byteOffset);
  const b = new DataView(theirs.buffer, theirs.byteOffset);
  let most = 0;
  for (let at = 0; at < ours.length; at += TREE_VERTEX_BYTES) {
    for (const k of [0, 2, 4])
      most = Math.max(most, Math.abs(a.getInt16(at + k, true) - b.getInt16(at + k, true)));
    for (const k of [8, 9, 10])
      most = Math.max(most, Math.abs(a.getInt8(at + k) - b.getInt8(at + k)));
    for (const k of [6, 7, 11, 16, 17, 18, 19])
      most = Math.max(most, Math.abs(ours[at + k]! - theirs[at + k]!));
  }
  return most;
}

const raw = join(work, 'raw');
const stems = readdirSync(raw)
  .filter(f => f.endsWith('.json'))
  .sort()
  .map(f => join(raw, f.slice(0, -5)));
mkdirSync(out, { recursive: true });
const base = new Part();
const near = new Part();
const species: TreesJson['species'] = [];
for (const stem of stems) {
  const info = JSON.parse(readFileSync(`${stem}.json`, 'utf8')) as Grown;
  const levels: PackedVariant['levels'] = [];
  for (let level = 0; level < LEVELS; level++)
    levels.push([...(level === 0 ? near : base).add(`${stem}-${level}`), info.reach[level]!]);
  (species[info.species] ??= { name: info.name, variants: [] }).variants!.push({
    height: info.height,
    crown: info.crown,
    ...(info.whitewashed && { whitewashed: true }),
    ...(info.pruned && { pruned: true }),
    levels,
  });
}
const facts = JSON.parse(readFileSync(join(work, 'cells.json'), 'utf8')) as LeafCell[];
const json: TreesJson = {
  version: 1,
  base: base.write('trees.bin'),
  near: near.write('trees-near.bin'),
  cells: facts.map(({ kind, name, layer, rect, box, metres, pivot, through }) => ({
    kind,
    name,
    layer,
    rect,
    box,
    metres,
    pivot,
    through,
  })),
  species,
};
writeFileSync(join(out, 'trees.json'), JSON.stringify(json) + '\n');
const pictures: [string, number][] = [
  ['leaves', TREE_LEAF_LAYERS],
  ['bark', TREE_BARK_LAYERS],
];
for (const [name, layers] of pictures)
  for (let i = 0; i < layers; i++)
    for (const end of ['.webp', '-n.webp'])
      copyFileSync(join(work, `${name}-${i}${end}`), join(out, `${name}-${i}${end}`));

const bytes = (file: string): Uint8Array => new Uint8Array(readFileSync(join(out, file)));
const start = performance.now();
const library = await decodeTrees(json, bytes('trees.bin'), bytes('trees-near.bin'));
const took = performance.now() - start;
const steps = apart(library.vertices, Buffer.concat([...base.plain, ...near.plain]));
if (steps > MOST_STEPS_APART) throw new Error(`Unfolded trees are ${steps} steps away`);
const files = readdirSync(out).map(f => bytes(f).length);
console.log(
  `${stems.length} trees, near ${json.near.indices / 3} triangles, middle and low ${json.base.indices / 3}\n`,
  `trees.bin ${bytes('trees.bin').length} B, trees-near.bin ${bytes('trees-near.bin').length} B,`,
  `all files ${(files.reduce((a, b) => a + b, 0) / 1e6).toFixed(2)} MB\n`,
  `unfolded in ${took.toFixed(0)} ms, at most ${steps} steps from build.py`,
);
