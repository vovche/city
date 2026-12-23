import { afterEach, describe, expect, test } from 'bun:test';
import { click, open, pointer, type Harness } from './cb-b0-harness';
import { describeSession } from '../../src/build/review';

let h: Harness;
afterEach(() => h?.close());
function start() {
  h = open();
  const e = h.editor;
  e.setCategory('zones');
  e.tools.planAction({ type: 'zone', kind: 'private' });
  return e;
}
function drag(x: number, z: number, a: number, b: number) {
  pointer('pointerdown', x, z);
  pointer('pointermove', a, b);
  pointer('pointerup', a, b);
}
const policy = { plot: 19.5, gableShare: 0.75, fences: { fence_wood: 2, fence_mesh: 0 } };

describe('B3 private sector tool', () => {
  test('a policy survives resizing and is described in the save review, switching to a park drops it', () => {
    const e = start();
    e.tools.planAction({ type: 'private', patch: policy });
    expect(e.session.canUndo).toBe(false);
    drag(220, 120, 310, 210);
    expect(e.session.value.zones?.[0]).toMatchObject({ kind: 'private', ...policy });
    expect(describeSession(e.session.value).join(' ')).toContain('75 %');
    const before = e.fileText();
    drag(220, 120, 215, 110);
    expect(e.session.value.zones?.[0]).toMatchObject(policy);
    expect(e.fileText()).not.toBe(before);
    e.tools.planAction({ type: 'zone', kind: 'park' });
    expect(Object.keys(e.session.value.zones![0]!).sort()).toEqual(['id', 'kind', 'poly']);
    e.undo();
    expect(e.session.value.zones?.[0]).toMatchObject(policy);
    e.undo();
    expect(e.fileText()).toBe(before);
  });
  test('each inspector command commits once, undo restores omission and invalid values are inert', () => {
    const e = start();
    click(220, 120);
    click(310, 210);
    const empty = e.fileText();
    e.tools.planAction({ type: 'private', patch: { plot: 0 } });
    expect(e.fileText()).toBe(empty);
    e.tools.planAction({ type: 'private', patch: policy });
    const withMix = e.fileText();
    e.tools.planAction({ type: 'private', patch: { fences: undefined } });
    expect(e.session.value.zones![0]!.fences).toBeUndefined();
    expect(e.session.value.zones![0]!.plot).toBe(19.5);
    e.undo();
    expect(e.fileText()).toBe(withMix);
    e.undo();
    expect(e.fileText()).toBe(empty);
    e.setLayer('ground', false);
    e.tools.planAction({ type: 'private', patch: policy });
    expect(e.fileText()).toBe(empty);
  });
});
