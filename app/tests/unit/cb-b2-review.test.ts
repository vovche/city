import { afterEach, describe, expect, test } from 'bun:test';
import { DRIVE, click, open, type Harness } from './cb-b0-harness';
import { hiddenBuildingMask } from '../../src/render/building-mask';
import {
  EMPTY_SESSION,
  Session,
  parseEdits,
  serialize,
  type EditSession,
} from '../../src/build/session';
import { readApplied } from '../../src/build/applied';
import type { ZoneEdit } from '../../src/build/plan';

let h: Harness | undefined;
afterEach(() => {
  h?.close();
  h = undefined;
});
const park: ZoneEdit = {
  id: 'z/1',
  kind: 'park',
  poly: [
    [10, 10],
    [20, 10],
    [20, 20],
    [10, 20],
  ],
};
const pavilion = { id: 'edit/1', x: 200, z: 200, yaw: 0, length: 10, width: 10, levels: 1 };
const applied: EditSession = { ...EMPTY_SESSION, added: [pavilion], zones: [park] };
const file = (value: EditSession, hash: string) => new File([serialize(value, hash)], 'test.edits');

describe('B2 package and file boundaries', () => {
  test('default materials survive removal of the final v2 section and v1 reload', () => {
    const s = new Session(parseEdits(serialize(applied, 'map'))!.session);
    s.setPlan({ zones: [] });
    const bytes = serialize(s.value, 'map');
    expect(JSON.parse(bytes).version).toBe(1);
    const loaded = parseEdits(bytes)!;
    expect(loaded.session.added).toHaveLength(1);
    expect(serialize(loaded.session, 'map')).toBe(bytes);
  });
  test('tree, fence, area and building ids share a namespace regardless of their spelling', () => {
    const s = new Session({
      ...EMPTY_SESSION,
      trees: [{ id: 'edit/1', op: 'add', x: 50, z: 50, kind: 'oak' }],
      fences: [
        {
          id: 't/1',
          pts: [
            [10, 10],
            [20, 10],
          ],
          type: 'fence_wood',
          height: 1.3,
        },
      ],
      treeAreas: [{ id: 'f/1', op: 'clear', poly: park.poly }],
    });
    expect(s.nextTreeId()).toBe('t/2');
    expect(s.nextFenceId()).toBe('f/2');
    expect(s.nextAddedId()).toBe('edit/2');
    h = open(undefined, {}, { applied: s.value });
    const e = h.editor;
    click(50, 50);
    e.movePlaced('edit/1', [53, 51]);
    expect(e.store.treeById('edit/1')?.x).toBe(53);
    e.setLayer('trees', false);
    expect(e.selection).toBeNull();
    e.movePlaced('edit/1', [55, 55]);
    expect(e.store.treeById('edit/1')?.x).toBe(53);
    click(15, 10);
    expect(e.selection).toEqual({ kind: 'placed', id: 't/1' });
    e.setLayer('fences', false);
    expect(e.selection).toBeNull();
  });
  test('a baked added building uses its real footprint for the H mask', () => {
    h = open(['osm/1', 'edit/1'], {}, { applied });
    const e = h.editor;
    expect(e.pick([200, 200])).toEqual({ kind: 'placed', id: 'edit/1' });
    expect(e.hideUnderCursor([200, 200])).toBe(true);
    expect(hiddenBuildingMask(h.scene).count).toBe(1);
    expect(e.pick([200, 200])).toBeNull();
    expect(e.store.unsaved).toBe(false);
    e.showAllHidden();
    expect(hiddenBuildingMask(h.scene).count).toBe(0);
  });
  test('a collision-only row blocks a road without acquiring an editable id', () => {
    h = open([null, 'osm/2']);
    const e = h.editor;
    expect(e.pick([100, 100])).toBeNull();
    expect(e.stats().buildings).toBe(1);
    e.setCategory('roads');
    click(70, 100);
    click(130, 100);
    expect(e.tools.road.hits).toHaveLength(1);
    e.tools.planAction({ type: 'finish' });
    const hit = e.api.issues().find(issue => issue.kind === 'building-road');
    expect(hit?.at).toEqual([100, 100]);
    expect(e.store.indexOf(hit!.id)).toBe(0);
    expect(e.mapState().dots.some(d => d.x === 100 && d.z === 100)).toBe(true);
    expect(e.session.value.buildings).toBeEmpty();
    expect(e.fileText()).not.toContain(hit!.id);
  });
  test('unaddressable footprints stay countable and hideable, never exported as edits', () => {
    h = open(['ms/42', 'osm/1']);
    const e = h.editor;
    click(100, 100);
    expect(e.notice).toContain('ms/42');
    expect(e.selected).toBe(-1);
    e.selectInBox([91, 91], [110, 110]);
    expect(e.selected).toBe(-1);
    e.setCategory('bulldozer');
    click(100, 100);
    expect(e.hideUnderCursor([100, 100])).toBe(true);
    expect(e.stats().buildings).toBe(2);
    expect(e.session.canUndo).toBe(false);
    expect(e.session.value.buildings).toEqual([]);
  });
  test('a package r/n with a missing sidecar is not an editable object or a free id', () => {
    h = open(
      undefined,
      {},
      {
        drive: {
          ...DRIVE,
          roads: [
            [
              'service',
              [
                [10, 10],
                [60, 10],
              ],
            ],
          ],
          roadIds: ['r/1'],
        },
      },
    );
    const e = h.editor;
    e.setCategory('roads');
    click(30, 10);
    expect(e.tools.planPanel).toMatchObject({ selected: true, editable: false });
    e.tools.planAction({ type: 'draw' });
    click(290, 220);
    click(340, 220);
    e.tools.planAction({ type: 'finish' });
    expect(e.session.value.roads?.[0]?.id).toBe('r/2');
    expect(e.store.roads.length).toBe(2);
  });
  test('legacy records incompatible with v2 cannot turn into a broken download', () => {
    h = open();
    const e = h.editor;
    e.session.upsertFence({
      id: 'f/1',
      pts: [
        [10, 10],
        [50, 10],
      ],
      type: 'fence_green',
      height: 1,
    });
    e.session.setPlan({ zones: [park] });
    e.requestSave();
    expect(e.files.saveReview).toBe(false);
    expect(e.notice).toContain('v2');
    expect(e.session.value.zones).toHaveLength(1);
    e.session.removePlaced('f/1');
    e.requestSave();
    expect(e.files.saveReview).toBe(true);
  });
  test('the same baked file can reopen across a world hash change, another file cannot', async () => {
    h = open(['osm/1', 'edit/1'], {}, { applied, worldHash: 'new' });
    const e = h.editor;
    e.session.setPlan({ zones: [] });
    await e.importFile(file(applied, 'before'));
    expect(e.notice).toBeNull();
    expect(e.fileText()).toBe(serialize(applied, 'new'));
    expect(e.store.unsaved).toBe(false);
    await e.importFile(file({ ...applied, added: [] }, 'before'));
    expect(e.notice).toContain('worldHash');
    expect(e.fileText()).toBe(serialize(applied, 'new'));
  });
  test('the newest file wins and an unreadable file keeps the session and undo intact', async () => {
    h = open();
    const e = h.editor;
    let release!: (text: string) => void;
    const pending = new Promise<string>(resolve => {
      release = resolve;
    });
    const first = e.importFile(Object.assign(new File([], 'old.edits'), { text: () => pending }));
    await e.importFile(file(applied, 'new'));
    release(serialize(EMPTY_SESSION, 'old'));
    await first;
    expect(e.session.value.added).toHaveLength(1);
    await e.importFile(
      Object.assign(new File([], 'missing.edits'), {
        text: async () => {
          throw Error('missing');
        },
      }),
    );
    expect(e.notice).toContain('прочитати');
    expect(e.session.value.added).toHaveLength(1);
    e.undo();
    expect(e.session.value.added).toHaveLength(0);
  });
  test('a corrupt legacy sidecar cannot silently lose an object', async () => {
    const raw = JSON.stringify({
      format: 'bell-okhtyrka.edits',
      version: 1,
      added: [pavilion, { id: 'edit/2' }],
    });
    await expect(readApplied('/drive.json', async () => new Response(raw))).rejects.toThrow();
  });
});
