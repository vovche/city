import { beforeAll, describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  decodeTrees,
  TREE_BARK_LAYERS,
  TREE_BARK_UV,
  TREE_LEAF_LAYERS,
  TREE_SPECIES,
  TREE_UNITS_PER_METRE,
  TREE_VERTEX_BYTES,
  type TreeLevel,
  type TreeLibrary,
  type TreesJson,
} from '../../src/render/forest/tree-format';

const FOLDER = join(import.meta.dir, '../../public/assets/trees');
const MOST_BYTES = 7e6;
/** Patience on a busy machine. */
const SLOW_MS = 60_000;
/** Low cards and the foot of the trunk reach a little into the ground, m. */
const MOST_UNDER_GROUND = -0.5;
/** Fewest and most triangles of the near, middle and low level. */
const TRIANGLES = [
  [2000, 16000],
  [600, 2000],
  [120, 300],
] as const;

const file = (name: string): Uint8Array => new Uint8Array(readFileSync(join(FOLDER, name)));
const json = JSON.parse(readFileSync(join(FOLDER, 'trees.json'), 'utf8')) as TreesJson;
let library: TreeLibrary;
let bytes: DataView;

beforeAll(async () => {
  library = await decodeTrees(json, file(json.base.file), file(json.near.file));
  bytes = new DataView(library.vertices.buffer);
}, SLOW_MS);

/** Calls `see` with the byte offset of every vertex a level uses. */
function eachVertex(level: TreeLevel, see: (at: number) => void): void {
  for (let i = level.first; i < level.first + level.count; i++)
    see(library.indices[i]! * TREE_VERTEX_BYTES);
}

describe('tree library', () => {
  test(
    'has every species of the map, in its order, with two to five forms',
    () => {
      expect(library.species.map(s => s.name)).toEqual([...TREE_SPECIES]);
      for (const { variants } of library.species) {
        expect(variants.length).toBeGreaterThanOrEqual(2);
        expect(variants.length).toBeLessThanOrEqual(5);
      }
      const lindens = library.species[TREE_SPECIES.indexOf('linden')]!.variants;
      expect(lindens.some(v => v.pruned)).toBe(true);
      expect(lindens.some(v => v.whitewashed)).toBe(true);
      expect(lindens.some(v => !v.whitewashed)).toBe(true);
    },
    SLOW_MS,
  );

  test(
    'every level is a range of triangles of its own size, near ones last in the buffer',
    () => {
      const ranges: TreeLevel[] = [];
      for (const { variants } of library.species)
        for (const { levels } of variants) {
          expect(levels.length).toBe(3);
          levels.forEach((level, i) => {
            const [least, most] = TRIANGLES[i]!;
            expect(level.count % 3).toBe(0);
            expect(level.count / 3).toBeGreaterThanOrEqual(least);
            expect(level.count / 3).toBeLessThanOrEqual(most);
            if (i > 0) expect(level.to).toBeGreaterThan(levels[i - 1]!.to);
            expect(level.first >= json.base.indices).toBe(i === 0);
            ranges.push(level);
          });
        }
      ranges.sort((a, b) => a.first - b.first);
      let next = 0;
      for (const { first, count } of ranges) {
        expect(first).toBe(next);
        next += count;
      }
      expect(next).toBe(library.indices.length);
    },
    SLOW_MS,
  );

  test(
    'trees have the height and width that the list says, and stand on the ground',
    () => {
      for (const { variants } of library.species)
        for (const { height, crown, levels } of variants)
          for (const level of levels) {
            let top = 0;
            let foot = 9;
            let wide = 0;
            eachVertex(level, at => {
              const y = bytes.getInt16(at + 2, true) / TREE_UNITS_PER_METRE;
              const x = bytes.getInt16(at, true) / TREE_UNITS_PER_METRE;
              const z = bytes.getInt16(at + 4, true) / TREE_UNITS_PER_METRE;
              top = Math.max(top, y);
              foot = Math.min(foot, y);
              wide = Math.max(wide, Math.hypot(x, z));
            });
            expect(Math.abs(top / height - 1)).toBeLessThan(0.16);
            expect(foot).toBeLessThanOrEqual(0);
            expect(foot).toBeGreaterThan(MOST_UNDER_GROUND);
            expect(wide).toBeLessThan(crown * 1.6 + 0.5);
          }
    },
    SLOW_MS,
  );

  test(
    'every vertex has a picture that exists and a normal of length one',
    () => {
      const at = { layer: 16, kind: 17 };
      for (let v = 0; v < library.vertices.length; v += TREE_VERTEX_BYTES) {
        const leaf = library.vertices[v + at.kind]!;
        // 0 bark, 1 leaf card, 2 a leaf card that stays through the winter.
        if (leaf > 2) throw new Error(`kind ${leaf}`);
        if (library.vertices[v + at.layer]! >= (leaf ? TREE_LEAF_LAYERS : TREE_BARK_LAYERS))
          throw new Error('layer');
        const n = Math.hypot(bytes.getInt8(v + 8), bytes.getInt8(v + 9), bytes.getInt8(v + 10));
        if (Math.abs(n / 127 - 1) > 0.03) throw new Error(`normal ${n}`);
        if (bytes.getInt8(v + 11) < 0) throw new Error('openness');
      }
      for (const i of library.indices)
        if (i * TREE_VERTEX_BYTES >= library.vertices.length) throw new Error('index');
    },
    SLOW_MS,
  );

  test(
    'bark never leaves the range of its texture coordinates',
    () => {
      let most = 0;
      for (let v = 0; v < library.vertices.length; v += TREE_VERTEX_BYTES)
        if (library.vertices[v + 17] === 0) most = Math.max(most, bytes.getUint16(v + 14, true));
      expect(most / TREE_BARK_UV).toBeLessThan(16);
    },
    SLOW_MS,
  );

  test(
    'phones get the middle and low levels alone',
    async () => {
      const small = await decodeTrees(json, file(json.base.file));
      expect(small.hasNear).toBe(false);
      for (const { variants } of small.species)
        for (const { levels } of variants) {
          expect(levels.length).toBe(2);
          for (const { first, count } of levels)
            expect(first + count).toBeLessThanOrEqual(small.indices.length);
        }
    },
    SLOW_MS,
  );

  test(
    'a cut off file is refused',
    async () => {
      await expect(decodeTrees(json, file(json.base.file).subarray(0, 1000))).rejects.toThrow(
        'cut off',
      );
    },
    SLOW_MS,
  );

  test(
    'all pictures are there and the library stays within its weight',
    () => {
      const files = readdirSync(FOLDER);
      for (let i = 0; i < TREE_LEAF_LAYERS; i++) expect(files).toContain(`leaves-${i}-n.webp`);
      for (let i = 0; i < TREE_BARK_LAYERS; i++) expect(files).toContain(`bark-${i}.webp`);
      const sum = files.reduce((all, name) => all + statSync(join(FOLDER, name)).size, 0);
      expect(sum).toBeLessThan(MOST_BYTES);
    },
    SLOW_MS,
  );
});
