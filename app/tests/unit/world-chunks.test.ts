import { describe, expect, test } from 'bun:test';
import { parseWorldChunks, splitWorldChunks } from '../../src/app/world-chunks';

const chunk = (id: string, x: number, glb = `okhtyrka-${id}.glb`): Record<string, unknown> => ({
  id,
  glb,
  centre: [x, 0],
  bytes: 1000 + x,
  triangles: 10,
});
const manifest = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  format: 1,
  world: 'w',
  grid: 2,
  spawn: '1_0',
  chunks: [chunk('0_0', -5), chunk('1_0', 5)],
  ...over,
});

describe('parseWorldChunks', () => {
  test('keeps every chunk with centre and bytes; spawn is the first tile', () => {
    const parsed = parseWorldChunks(manifest())!;
    expect(parsed.world).toBe('w');
    expect(parsed.chunks.map(c => c.id)).toEqual(['0_0', '1_0']);
    const { first, rest } = splitWorldChunks(parsed);
    expect(first).toMatchObject({ id: '1_0', centre: [5, 0], bytes: 1005 });
    expect(rest).toEqual([expect.objectContaining({ id: '0_0', centre: [-5, 0], bytes: 995 })]);
  });

  test('keeps the optional file for vegetation together with the package identifier', () => {
    const vegetation = 'vegetation.bin?v=2026-07';
    expect(parseWorldChunks(manifest({ vegetation }))).toMatchObject({ world: 'w', vegetation });
    for (const value of [undefined, '', false, 1, {}])
      expect(parseWorldChunks(manifest({ vegetation: value }))!.vegetation).toBeUndefined();
  });

  test('unknown spawn falls back to the first chunk', () => {
    const parsed = parseWorldChunks(manifest({ spawn: 'nope' }))!;
    expect(splitWorldChunks(parsed).first.id).toBe('0_0');
  });

  test('tolerates unknown extra keys', () => {
    const c = { ...chunk('0_0', 0), extra: 1 };
    expect(parseWorldChunks(manifest({ chunks: [c], extra: true, spawn: '0_0' }))).not.toBeNull();
  });

  test('parses the optional far LOD and explicit bounds', () => {
    const withFar = {
      ...chunk('0_0', 0),
      bounds: [-460, -460, 460, 460],
      far: { glb: 'okhtyrka-0_0-far.glb', bytes: 200, triangles: 4 },
    };
    const parsed = parseWorldChunks(manifest({ chunks: [withFar], spawn: '0_0' }))!;
    expect(parsed.chunks[0]!.bounds).toEqual([-460, -460, 460, 460]);
    expect(parsed.chunks[0]!.far).toEqual({
      glb: 'okhtyrka-0_0-far.glb',
      bytes: 200,
      triangles: 4,
    });
  });

  test('an optional packet may describe each LOD independently; a bad hint does not suppress its GLB', () => {
    const c = {
      ...chunk('0_0', 0),
      bctBytes: 4096,
      far: { glb: 'okhtyrka-0_0-far.glb', bytes: 1, triangles: 3, bctBytes: 128 },
    };
    const parsed = parseWorldChunks(manifest({ chunks: [c] }))!;
    expect(parsed.chunks[0]?.bctBytes).toBe(4096);
    expect(parsed.chunks[0]?.far?.bctBytes).toBe(128);
    for (const broken of [0, -1, 1.5, Infinity, 200 * 1024 * 1024, 'evil.url']) {
      const parsedBad = parseWorldChunks(manifest({ chunks: [{ ...c, bctBytes: broken }] }))!;
      expect(parsedBad.chunks[0]?.bctBytes).toBeUndefined();
      expect(parsedBad.chunks[0]?.glb).toBe('okhtyrka-0_0.glb');
    }
  });

  test('derives bounds from centre and tileSize when the manifest publishes none', () => {
    const parsed = parseWorldChunks(manifest({ tileSize: 920 }))!;
    expect(parsed.tileSize).toBe(920);
    expect(parsed.chunks[0]!.bounds).toEqual([-465, -460, 455, 460]);
  });

  test.each([
    ['far without glb', manifest({ chunks: [{ ...chunk('0_0', 0), far: { bytes: 1 } }] })],
    [
      'far with a bare glb name path',
      manifest({ chunks: [{ ...chunk('0_0', 0), far: { glb: '../x.glb', bytes: 1 } }] }),
    ],
    [
      'bounds with three numbers',
      manifest({ chunks: [{ ...chunk('0_0', 0), bounds: [1, 2, 3] }] }),
    ],
    ['inverted bounds', manifest({ chunks: [{ ...chunk('0_0', 0), bounds: [5, 0, 4, 4] }] })],
  ])('rejects malformed optional %s', (_name, input) => {
    expect(parseWorldChunks(input)).toBeNull();
  });

  test.each([
    ['bad format', manifest({ format: 2 })],
    ['empty chunks', manifest({ chunks: [] })],
    ['duplicate ids', manifest({ chunks: [chunk('0_0', 0), chunk('0_0', 1, 'b.glb')] })],
    ['non-finite centre', manifest({ chunks: [{ ...chunk('0_0', 0), centre: [Infinity, 0] }] })],
    ['absolute path', manifest({ chunks: [chunk('0_0', 0, '/etc/x.glb')] })],
    ['parent path', manifest({ chunks: [chunk('0_0', 0, '../x.glb')] })],
    ['url', manifest({ chunks: [chunk('0_0', 0, 'https://x.io/a.glb')] })],
    ['not an object', 'x'],
  ])('rejects %s', (_name, input) => {
    expect(parseWorldChunks(input)).toBeNull();
  });
});
