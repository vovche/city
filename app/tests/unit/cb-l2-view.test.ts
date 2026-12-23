import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Scene } from '@babylonjs/core/scene';
import {
  BUILDING_MASK_DEFINE,
  BUILDING_MASK_MAX,
  BUILDING_MASK_MARGIN_M,
  BUILDING_MASK_PLUGIN_NAME,
  BuildingMaskPlugin,
  expandFootprint,
  hiddenBuildingMask,
  setHiddenBuildingMask,
  type MaskFootprint,
} from '../../src/render/building-mask';
import { attachEditorViewPlugins } from '../../src/render/editor-view-plugins';
import { attachHeightfield, type HeightfieldMeta } from '../../src/render/city-heightfield';
import {
  SLICE_MAX_M,
  SLICE_MIN_M,
  VIEW_CLIP_DEFINE,
  VIEW_CLIP_PLUGIN_NAME,
  ViewClipPlugin,
  clampSlice,
  setViewSlice,
  viewSlice,
} from '../../src/render/view-clip';
import { ViewState } from '../../src/build/view-state';
import type { Scene as SceneType } from '@babylonjs/core/scene';
import { click, open, pointer, press, type Harness } from './cb-b0-harness';

let h: Harness | null = null;
afterEach(() => {
  h?.close();
  h = null;
});

const sceneOf = (harness: Harness): SceneType =>
  (harness.editor as unknown as { o: { scene: SceneType } }).o.scene;

describe('L2 hidden objects (view only)', () => {
  test('a hidden base building cannot be picked, boxed or bulldozed and leaves no session byte', () => {
    h = open();
    const e = h.editor;
    const before = e.fileText();
    expect(e.hideUnderCursor([100, 100])).toBe(true);
    expect(e.hiddenCount).toBe(1);
    expect(e.pick([100, 100])).toBeNull();
    expect(e.selectInBox([0, 0], [300, 300])).toBe(1);
    expect(e.bulldoze([100, 100])).toBe(false);
    expect(e.fileText()).toBe(before);
    expect(e.session.canUndo).toBe(false);
    expect(hiddenBuildingMask(sceneOf(h)).count).toBe(1);
    h.editor.hudView.render();
    expect(h.hudModels.at(-1)!.hiddenCount).toBe(1);
    expect(e.showAllHidden()).toBe(true);
    expect(e.hiddenCount).toBe(0);
    expect(e.pick([100, 100])).toEqual({ kind: 'building', index: 0 });
    expect(hiddenBuildingMask(sceneOf(h)).count).toBe(0);
    expect(e.fileText()).toBe(before);
  });

  test('a hidden placed tree is skipped while the other targets and session bytes stay', () => {
    h = open();
    const e = h.editor;
    e.plantTree([300, 300]);
    const tree = e.trees[0]!;
    const before = e.fileText();
    expect(e.hideUnderCursor([300, 300])).toBe(true);
    expect(e.pick([300, 300])).toBeNull();
    expect(e.selectInBox([0, 0], [400, 400])).toBe(2);
    expect(e.fileText()).toBe(before);
    expect(e.showAllHidden()).toBe(true);
    expect(e.pick([300, 300])).toEqual({ kind: 'placed', id: tree.id });
  });

  test('hiding a selected group member drops it from the group and clears a hidden primary', () => {
    h = open();
    const e = h.editor;
    e.select(0);
    e.select(1, true);
    expect(e.groupSize).toBe(1);
    expect(e.hideUnderCursor([200, 200])).toBe(true);
    expect(e.selection).toEqual({ kind: 'building', index: 0 });
    expect(e.groupSize).toBe(0);
    expect(e.hideUnderCursor([100, 100])).toBe(true);
    expect(e.selection).toBeNull();
    expect(e.targets()).toEqual([]);
  });

  test('H hides the object under the cursor and Alt+H shows everything', () => {
    h = open();
    const e = h.editor;
    pointer('pointermove', 100, 100);
    press('KeyH', 'h');
    expect(e.hiddenCount).toBe(1);
    expect(e.pick([100, 100])).toBeNull();
    press('KeyH', 'h', { altKey: true });
    expect(e.hiddenCount).toBe(0);
    expect(e.pick([100, 100])).toEqual({ kind: 'building', index: 0 });
  });

  test('undoing a creation forgets its hidden view state, redo shows it again', () => {
    h = open();
    const e = h.editor;
    e.plantTree([300, 300]);
    expect(e.hideUnderCursor([300, 300])).toBe(true);
    expect(e.hiddenCount).toBe(1);
    e.undo();
    expect(e.trees).toHaveLength(0);
    expect(e.hiddenCount).toBe(0);
    e.redo();
    expect(e.trees).toHaveLength(1);
    expect(e.hiddenCount).toBe(0);
    expect(e.pick([300, 300])).toEqual({ kind: 'placed', id: e.trees[0]!.id });
  });

  test('H on a hidden object does not touch the session undo stack or file', () => {
    h = open();
    const e = h.editor;
    const before = e.fileText();
    click(100, 100);
    expect(e.selection).toEqual({ kind: 'building', index: 0 });
    press('KeyH', 'h');
    expect(e.selection).toBeNull();
    expect(e.fileText()).toBe(before);
    expect(e.session.canUndo).toBe(false);
  });

  test('ViewState ignores a duplicate hide and reports whether show-all changed anything', () => {
    const view = new ViewState();
    const target = { kind: 'building', index: 3 } as const;
    expect(view.hide(target)).toBe(true);
    expect(view.hide(target)).toBe(false);
    expect(view.hiddenCount).toBe(1);
    expect(view.showAll()).toBe(true);
    expect(view.showAll()).toBe(false);
    expect(view.hiddenCount).toBe(0);
    const gone = { kind: 'placed', id: 't/9' } as const;
    view.hide(gone);
    expect(view.prune(target => target.kind === 'building')).toBe(true);
    expect(view.hiddenCount).toBe(0);
  });
});

describe('L2 building mask footprints', () => {
  const square: MaskFootprint = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ];

  test('a footprint is expanded by 0.3 m along every edge, in either winding', () => {
    const grown = expandFootprint(square, BUILDING_MASK_MARGIN_M);
    const xs = grown.map(p => p[0]);
    const zs = grown.map(p => p[1]);
    expect(Math.min(...xs)).toBeCloseTo(-0.3, 9);
    expect(Math.max(...xs)).toBeCloseTo(10.3, 9);
    expect(Math.min(...zs)).toBeCloseTo(-0.3, 9);
    expect(Math.max(...zs)).toBeCloseTo(10.3, 9);
    const reverse = expandFootprint([...square].reverse() as unknown as MaskFootprint, 0.3);
    expect(Math.min(...reverse.map(p => p[0]))).toBeCloseTo(-0.3, 9);
    expect(Math.max(...reverse.map(p => p[1]))).toBeCloseTo(10.3, 9);
  });

  test('up to 64 footprints are packed as two vec4 per quad', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const many = Array.from({ length: BUILDING_MASK_MAX + 10 }, (_, i) => {
        const x = i * 20;
        return [
          [x, 0],
          [x + 10, 0],
          [x + 10, 10],
          [x, 10],
        ] as MaskFootprint;
      });
      setHiddenBuildingMask(scene, many);
      const mask = hiddenBuildingMask(scene);
      expect(mask.count).toBe(BUILDING_MASK_MAX);
      expect(mask.quads.length).toBe(BUILDING_MASK_MAX * 8);
      expect(mask.quads[0]).toBeCloseTo(-0.3, 5);
      expect(mask.quads[2]).toBeCloseTo(10.3, 5);
      expect(mask.quads[4]).toBeCloseTo(10.3, 5);
      expect(mask.quads[6]).toBeCloseTo(-0.3, 5);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('the plugin enables the mask define only for building materials', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const names = [
        'kit_atlas',
        'roof_red',
        'outdoor-batch/roof_red/key',
        'road_minor',
        'terrain',
      ];
      const expected = [true, true, true, false, false];
      const defines = names.map(name => {
        const material = new StandardMaterial(name, scene);
        const plugin = new BuildingMaskPlugin(material);
        const d: Record<string, unknown> = {};
        plugin.prepareDefines(d);
        return d[BUILDING_MASK_DEFINE];
      });
      expect(defines).toEqual(expected);
      const plugin = new BuildingMaskPlugin(new StandardMaterial('roof_red', scene));
      const fragment = plugin.getCustomCode('fragment')!;
      expect(fragment.CUSTOM_FRAGMENT_DEFINITIONS).toContain('bellMaskInside');
      expect(fragment.CUSTOM_FRAGMENT_BEFORE_FOG).toContain(`bellMaskI < ${BUILDING_MASK_MAX}`);
      expect(fragment.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('discard');
      expect(plugin.getUniforms().ubo).toContainEqual({
        name: 'bellMaskQuads',
        size: 4,
        type: 'vec4',
        arraySize: BUILDING_MASK_MAX * 2,
      });
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('editor plugins attach to existing and newly created materials and reset on dispose', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const before = new StandardMaterial('roof_red', scene);
      expect(before.pluginManager?.getPlugin(BUILDING_MASK_PLUGIN_NAME)).toBeFalsy();
      const attached = attachEditorViewPlugins(scene);
      expect(before.pluginManager?.getPlugin(BUILDING_MASK_PLUGIN_NAME)).toBeDefined();
      expect(before.pluginManager?.getPlugin(VIEW_CLIP_PLUGIN_NAME)).toBeDefined();
      setHiddenBuildingMask(scene, [square]);
      setViewSlice(scene, 12);
      const later = new StandardMaterial('kit_atlas', scene);
      expect(later.pluginManager?.getPlugin(BUILDING_MASK_PLUGIN_NAME)).toBeDefined();
      expect(later.pluginManager?.getPlugin(VIEW_CLIP_PLUGIN_NAME)).toBeDefined();
      attached.dispose();
      expect(hiddenBuildingMask(scene).count).toBe(0);
      expect(viewSlice(scene)).toBeNull();
      const after = new StandardMaterial('roof_red', scene);
      expect(after.pluginManager?.getPlugin(BUILDING_MASK_PLUGIN_NAME)).toBeFalsy();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});

describe('L2 height slice', () => {
  const meta: HeightfieldMeta = {
    image: 'heightfield.png',
    size: 2,
    x0: 0,
    z0: 0,
    width: 100,
    depth: 100,
    heightScale: 0.25,
    groundMin: 0,
    groundRange: 100,
  };

  test('slice height clamps to 2..60 m and null turns it off', () => {
    expect(SLICE_MIN_M).toBe(2);
    expect(SLICE_MAX_M).toBe(60);
    expect(clampSlice(null)).toBeNull();
    expect(clampSlice(0)).toBe(2);
    expect(clampSlice(99)).toBe(60);
    expect(clampSlice(12.5)).toBe(12.5);
  });

  test('the clip plugin defines terrain-relative discard only with a heightfield and skips sky/edit paint', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const rgba = new Uint8Array(2 * 2 * 4);
      const noMap = new StandardMaterial('roof_red', scene);
      const p0 = new ViewClipPlugin(noMap);
      const d0: Record<string, unknown> = {};
      p0.prepareDefines(d0, scene);
      expect(d0[VIEW_CLIP_DEFINE]).toBe(false);

      attachHeightfield(scene, { meta, rgba });
      for (const [name, expected] of [
        ['roof_red', true],
        ['outdoor-batch/roof_red/key', true],
        ['city-sky', false],
        ['edit/roads', false],
      ] as const) {
        const material = new StandardMaterial(name, scene);
        const plugin = new ViewClipPlugin(material);
        const d: Record<string, unknown> = {};
        plugin.prepareDefines(d, scene);
        expect(d[VIEW_CLIP_DEFINE]).toBe(expected);
        if (expected) {
          const fragment = plugin.getCustomCode('fragment')!;
          expect(fragment.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('texture2D(bellViewHfTex');
          expect(fragment.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('discard');
          // Outside the heightfield (region tiles at ±15.6 km) fragments stay visible.
          const code = fragment.CUSTOM_FRAGMENT_BEFORE_FOG!;
          const guard = code.indexOf('if (bellViewUv.x >= 0.0');
          const discard = code.indexOf('discard;');
          expect(guard).toBeGreaterThan(-1);
          expect(discard).toBeGreaterThan(guard);
          expect(code.slice(code.indexOf('if (bellViewHfB.w > 0.5)'), guard)).not.toContain(
            'discard',
          );
          const samplers: string[] = [];
          plugin.getSamplers(samplers);
          expect(samplers).toEqual(['bellViewHfTex']);
        }
      }
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('the editor stores the slice as view state, not in the session file', () => {
    h = open();
    const e = h.editor;
    const before = e.fileText();
    e.setSlice(1);
    expect(e.sliceM).toBe(2);
    expect(viewSlice(sceneOf(h))).toBe(2);
    e.setSlice(120);
    expect(e.sliceM).toBe(60);
    e.setSlice(12.5);
    expect(e.sliceM).toBe(12.5);
    expect(e.fileText()).toBe(before);
    h.editor.hudView.render();
    expect(h.hudModels.at(-1)!.sliceM).toBe(12.5);
    e.setSlice(null);
    expect(e.sliceM).toBeNull();
    expect(viewSlice(sceneOf(h))).toBeNull();
    expect(e.fileText()).toBe(before);
  });
});

describe('B0b + L2 HUD model and keys', () => {
  test('F1-F4 pick the camera bookmarks and H/Alt+H hide and restore', () => {
    h = open();
    const e = h.editor;
    const calls: number[] = [];
    Object.assign(e.camera.rts, {
      goAltitude: (altitudeM: number) => calls.push(altitudeM),
    });
    press('F1', 'F1');
    press('F2', 'F2');
    press('F3', 'F3');
    press('F4', 'F4');
    expect(calls).toEqual([1500, 400, 120, 20]);
    pointer('pointermove', 100, 100);
    press('KeyH', 'h');
    expect(e.hiddenCount).toBe(1);
    press('KeyH', 'h', { altKey: true });
    expect(e.hiddenCount).toBe(0);
  });

  test('the editor exposes layer switches and the HUD model mirrors heights, layers and view state', () => {
    h = open();
    const e = h.editor;
    e.setLayer('buildings', false);
    expect(h.visibility.get().buildings).toBe(false);
    expect(e.pick([100, 100])).toBeNull();
    e.setLayer('buildings', true);
    expect(e.pick([100, 100])).toEqual({ kind: 'building', index: 0 });
    e.setSlice(14);
    e.hideUnderCursor([100, 100]);
    e.hudView.render();
    const model = h.hudModels.at(-1)!;
    expect(model.altitudeM).toBe(450);
    expect(model.layers).toEqual(h.visibility.get());
    expect(model.hiddenCount).toBe(1);
    expect(model.sliceM).toBe(14);
  });
});
