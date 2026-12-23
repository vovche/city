import { expect, test } from 'bun:test';
import { SessionStore, type SessionStoreOptions } from '../../src/build/session-store';
import { EMPTY_SESSION } from '../../src/build/session';
import { isEmptySession } from '../../src/build/review';

const options = (worldHash: string, dx = 0): SessionStoreOptions => ({
  worldHash,
  world: {},
  ids: ['osm/1'],
  drive: {
    spawn: { x: 10, z: 10, yaw: 0 },
    buildings: [[0 + dx, 0, 10 + dx, 0, 10 + dx, 10, 0 + dx, 10, 0, 6]],
    terrain: {
      x0: -100,
      z0: -100,
      n: 1,
      cell: 200,
      heights: [
        [0, 0],
        [0, 0],
      ],
    },
    roads: [],
    roadIds: [],
  } as unknown as SessionStoreOptions['drive'],
});
test('opening a new preview keeps the original file base even before the first hot replacement', () => {
  const original = new SessionStore(options('67195eb756bbccc4'));
  const preview = new SessionStore({
    ...options('7e9cb7d182ad85b3'),
    world: { preview: { baseWorldHash: '67195eb756bbccc4' } },
    applied: EMPTY_SESSION,
  });
  expect(preview.worldHash).not.toBe(original.worldHash);
  expect(preview.fileText()).toBe(original.fileText());
  expect(preview.unsaved).toBe(false);
});

test('the same session, byte identity, saved state and history follow a new baked map and rollback', () => {
  const a = new SessionStore(options('origin'));
  const value = { ...EMPTY_SESSION, buildings: [{ id: 'osm/1', dx: 2, dz: 0, yaw: 0 }] };
  a.session.replace(value);
  expect(a.unsaved).toBe(true);
  const bytes = a.fileText();
  const b = new SessionStore({ ...options('new', 2), applied: value }, a);
  expect(b.session).toBe(a.session);
  expect(b.worldHash).toBe('new');
  expect(b.fileText()).toBe(bytes);
  expect(b.unsaved).toBe(true);
  expect(b.base).toEqual(a.base);
  expect(isEmptySession(b.diff.changed)).toBe(true);
  expect(b.session.undo()).toBe(true);
  expect(b.unsaved).toBe(false);
  expect(b.diff.removed.buildings[0]?.id).toBe('osm/1');
  expect(b.session.redo()).toBe(true);
  b.savedText = b.fileText();
  const previous = new SessionStore(options('origin'), b);
  expect(previous.fileText()).toBe(bytes);
  expect(previous.unsaved).toBe(false);
  expect(previous.diff.changed.buildings[0]?.id).toBe('osm/1');
  expect(previous.session.undo()).toBe(true);
  expect(previous.unsaved).toBe(true);
});

test('a generator rejection is a map problem on this snapshot only, preserving diagnostics and history', () => {
  const a = new SessionStore(options('origin'));
  a.session.replace({ ...EMPTY_SESSION, buildings: [{ id: 'osm/1', dx: 2, dz: 0, yaw: 0 }] });
  const diagnostics = a.plan.diagnostics;
  const bytes = a.fileText();
  a.plan.setBakeError('osm/1');
  expect(a.plan.diagnostics.issues[0]).toMatchObject({
    kind: 'generator',
    id: 'osm/1',
    at: [7, 5],
  });
  expect(a.plan.diagnostics.issues.slice(1)).toEqual(diagnostics.issues);
  expect(a.plan.diagnostics.conflicts).toBe(diagnostics.conflicts);
  expect(a.fileText()).toBe(bytes);
  a.plan.setBakeError('osm/999');
  expect(a.plan.diagnostics.issues[0]?.kind).toBe('generator-missing');
  a.plan.setBakeError();
  expect(a.plan.diagnostics.issues).toEqual(diagnostics.issues);
  a.plan.setBakeError('osm/1');
  expect(a.session.undo()).toBe(true);
  expect(a.plan.diagnostics.issues).toHaveLength(0);
  expect(a.session.redo()).toBe(true);
  expect(a.plan.diagnostics.issues).toEqual(diagnostics.issues);
});

test('a generator problem locates a road, parcel, planted tree, clearing, fence or placed house', () => {
  const a = new SessionStore(options('origin'));
  const poly: [number, number][] = [
    [11, 15],
    [30, 15],
    [30, 30],
    [11, 30],
  ];
  a.session.replace({
    ...EMPTY_SESSION,
    roads: [
      {
        id: 'r/1',
        kind: 'residential',
        pts: [
          [18, 21],
          [28, 26],
        ],
      },
    ],
    zones: [{ id: 'z/1', kind: 'none', poly }],
    trees: [{ id: 't/1', op: 'add', x: 23, z: 28, kind: 'oak' }],
    fences: [
      {
        id: 'f/1',
        pts: [
          [17, 22],
          [24, 27],
        ],
        type: 'fence_wood',
        height: 2,
      },
    ],
    treeAreas: [{ id: 't/2', op: 'clear', poly }],
    added: [{ id: 'edit/1', x: 32, z: 33, yaw: 0, width: 7, length: 11, levels: 1 }],
  });
  for (const [id, at] of Object.entries<[number, number]>({
    'r/1': [18, 21],
    'z/1': [11, 15],
    't/1': [23, 28],
    't/2': [11, 15],
    'f/1': [17, 22],
    'edit/1': [32, 33],
  })) {
    a.plan.setBakeError(id);
    expect(a.plan.diagnostics.issues[0]).toEqual({ id, kind: 'generator', at });
  }
});
