import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseEdits, serialize, Session, type Pt } from '../../src/build/session';
import { sessionDiff } from '../../src/build/applied';
import { type TreeArea, type ZoneEdit } from '../../src/build/plan';

const poly: Pt[] = [
  [0, 0],
  [20, 0],
  [20, 20],
  [0, 20],
];
const parcel: ZoneEdit = { id: 'z/1', kind: 'private', poly };
const planted: TreeArea = { id: 't/1', op: 'scatter', poly, kind: 'linden', perHa: 200 };
const file = (zone: object) =>
  parseEdits(
    JSON.stringify({
      format: 'bell-okhtyrka.edits',
      version: 2,
      base: { worldHash: 'demo' },
      zones: [zone],
    }),
  );

describe('B3 private parcels', () => {
  test('optional fields stay absent, explicit endpoints and decimal pitches round-trip', () => {
    for (const fields of [
      {},
      { plot: 18, gableShare: 0 },
      { plot: 30, gableShare: 1 },
      { plot: 19.5, gableShare: 0.125 },
    ]) {
      const row = { ...parcel, ...fields };
      const input = file(row)!;
      expect(input?.session.zones).toEqual([row]);
      expect(JSON.parse(serialize(input.session, 'demo')).zones).toEqual([row]);
    }
  });
  test('a policy change is one diff and one undo, independent of key order', () => {
    const zone = {
      ...parcel,
      gableShare: 0.3,
      fences: { fence_wood: 3, fence_mesh: 0, fence_blue: 1 },
      plot: 22,
    };
    const reordered = {
      ...parcel,
      plot: 22,
      fences: { fence_blue: 1, fence_mesh: 0, fence_wood: 3 },
      gableShare: 0.3,
    };
    const session = new Session(file(zone)!.session);
    const original = serialize(session.value, 'demo');
    expect(original).toBe(serialize(file(reordered)!.session, 'demo'));
    expect(session.setPlan({ zones: [reordered] })).toBe(false);
    expect(session.canUndo).toBe(false);
    expect(session.setPlan({ zones: [{ ...zone, plot: 25 }] })).toBe(true);
    expect(sessionDiff(session.value, file(zone)!.session).changed.zones).toEqual([
      { ...zone, plot: 25 },
    ]);
    expect(session.undo()).toBe(true);
    expect(serialize(session.value, 'demo')).toBe(original);
    expect(session.redo()).toBe(true);
    expect(session.value.zones?.[0]?.plot).toBe(25);
  });
  test('bad ranges, foreign mixes, nulls or leaked policy fields reject the entire operation', () => {
    for (const patch of [
      { plot: 17.99 },
      { plot: 30.01 },
      { plot: true },
      { plot: null },
      { plot: '22' },
      { gableShare: -0.1 },
      { gableShare: 1.01 },
      { gableShare: '1' },
      { gableShare: null },
      { fences: {} },
      { fences: null },
      { fences: { fence_wood: 0 } },
      { fences: { fence_mesh: -1 } },
      { fences: { fence_green: 2 } },
      { fences: { fence_wood: 1, typo: 2 } },
      { kind: 'park', plot: 22 },
      { kind: 'none', gableShare: 0 },
      { kind: 'square', fences: { fence_wood: 3 } },
    ]) {
      const row = { ...parcel, ...patch };
      expect(file(row)).toBeNull();
      const session = new Session();
      expect(session.setPlan({ zones: [row as ZoneEdit] })).toBe(false);
      expect(session.canUndo).toBe(false);
    }
    expect(file({ ...parcel, house: 'unknown' })).toBeNull();
  });
  test('the full Kalynova quarter keeps its generator bytes and starts with no difference', () => {
    const bytes = readFileSync(
      new URL('../fixtures/okhtyrka-quarter.edits', import.meta.url),
      'utf8',
    );
    const input = parseEdits(bytes, true)!;
    const session = new Session(input.session);
    expect(serialize(session.value, '67195eb756bbccc4')).toBe(bytes);
    expect(session.value.zones?.[0]).toMatchObject({ kind: 'private', plot: 21, gableShare: 0.65 });
    expect(session.value.treeAreas?.length).toBe(4);
    expect(sessionDiff(input.session, session.value).changed.zones).toEqual([]);
  });
});

describe('B3 tree areas', () => {
  test('a stamp and a clearing can overlap, reserve IDs and undo independently', () => {
    const s = new Session();
    const cleared: TreeArea = { id: 't/2', op: 'clear', poly };
    expect(s.setPlan({ treeAreas: [planted] })).toBe(true);
    expect(s.nextTreeId()).toBe('t/2');
    expect(s.setPlan({ treeAreas: [cleared, planted] })).toBe(true);
    const text = serialize(s.value, 'demo');
    expect(parseEdits(text, true)?.session.treeAreas).toEqual([planted, cleared]);
    expect(s.undo()).toBe(true);
    expect(s.value.treeAreas).toEqual([planted]);
    expect(s.redo()).toBe(true);
    expect(serialize(s.value, 'demo')).toBe(text);
  });
  test('no empty loop, ID alias, fractional density or unknown species can enter history', () => {
    const s = new Session();
    s.upsertTree({ id: 't/3', kind: 'oak', op: 'add', x: 7, z: 1 });
    for (const rows of [
      [planted, planted],
      [{ ...planted, id: 't/3' }],
      [{ ...planted, poly: poly.slice(0, 2) }],
      [{ ...planted, kind: 'fern' }],
      [{ ...planted, perHa: 15.7 }],
      [{ ...planted, perHa: 9 }],
      [{ ...planted, perHa: 401 }],
    ])
      expect(s.setPlan({ treeAreas: rows })).toBe(false);
    expect(s.canUndo).toBe(false);
    expect(JSON.parse(serialize(s.value, 'demo')).version).toBe(1);
  });
});
