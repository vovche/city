import { afterEach, describe, expect, test } from 'bun:test';
import { changePoints, planFrame } from '../../src/build/plan-focus';
import { parseEdits, serialize } from '../../src/build/session';
import { click, open, press, type Harness } from './cb-b0-harness';

let h: Harness | undefined;
afterEach(() => {
  h?.close();
  h = undefined;
});
const fov = (55 * Math.PI) / 180;
describe('B2 locating the blueprint', () => {
  test('the river walk is a canonical, loadable example with a compact extent', async () => {
    const bytes = await Bun.file(
      new URL('../fixtures/okhtyrka-park.edits', import.meta.url),
    ).text();
    const example = parseEdits(bytes)!;
    expect(serialize(example.session, example.worldHash!)).toEqual(bytes);
    expect(example.session.roads).toHaveLength(6);
    expect(example.session.zones).toHaveLength(4);
    h = open();
    const e = h.editor;
    e.session.replace(example.session);
    const pts = changePoints(e.store, e.tools.visible, e.view);
    const full = planFrame(pts, 0, fov, 1440, 900)!;
    expect(full.x).toBeCloseTo(582.5);
    expect(full.z).toBeCloseTo(550.29);
    expect(full.altitude).toBeGreaterThan(380);
    expect(full.altitude).toBeLessThan(600);
    const portrait = planFrame(pts, 0, fov, 390, 844)!;
    expect(portrait.altitude).toBeGreaterThan(full.altitude);
    const rotated = planFrame(pts, Math.PI / 2, fov, 1440, 900)!;
    expect(rotated.x).toBeCloseTo(full.x);
    expect(rotated.z).toBeCloseTo(full.z);
    expect(rotated.altitude).toBeGreaterThan(full.altitude);
  });
  test('the F shortcut favours a selected street or zone and does not commit a draft', () => {
    h = open();
    const e = h.editor;
    const frames: number[][] = [];
    e.camera.rts.focus = (x, z, altitude) => frames.push([x, z, altitude ?? 0]);
    press('KeyF', 'f');
    expect(frames).toHaveLength(0);
    e.setCategory('roads');
    click(40, 0);
    press('KeyF', 'f');
    expect(frames.at(-1)?.slice(0, 2)).toEqual([30, 40]);
    e.setCategory('zones');
    click(210, 220);
    press('KeyF', 'f');
    expect(frames).toHaveLength(1);
    expect(e.session.canUndo).toBe(false);
    click(250, 270);
    const before = e.fileText();
    press('KeyF', 'f');
    expect(frames.at(-1)?.slice(0, 2)).toEqual([230, 245]);
    expect(e.fileText()).toBe(before);
    e.setLayer('ground', false);
    e.hudView.focusPlan(false);
    expect(frames).toHaveLength(2);
    expect(e.notice).toContain('шари');
    e.setLayer('ground', true);
    e.hudView.focusPlan(false);
    expect(frames).toHaveLength(3);
    expect(e.notice).toBeNull();
    expect(e.fileText()).toBe(before);
  });
  test('hidden objects never pull the camera away from visible changes', () => {
    h = open();
    const e = h.editor;
    e.session.upsertTree({ id: 't/1', op: 'add', kind: 'oak', x: 110, z: 250 });
    e.session.upsertTree({ id: 't/2', op: 'add', kind: 'oak', x: 410, z: 410 });
    expect(e.hideUnderCursor([410, 410])).toBe(true);
    expect(changePoints(e.store, e.tools.visible, e.view)).toEqual([[110, 250]]);
    e.setLayer('trees', false);
    expect(changePoints(e.store, e.tools.visible, e.view)).toBeEmpty();
    expect(planFrame([], 0, fov, 1440, 900)).toBeNull();
  });
});
