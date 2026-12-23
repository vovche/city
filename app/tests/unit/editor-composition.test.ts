import { afterEach, describe, expect, test } from 'bun:test';
import { CommandHistory } from '../../src/build/command-history';
import { CameraController } from '../../src/build/camera-controller';
import { Commands } from '../../src/build/commands';
import { Editor } from '../../src/build/editor';
import { FileController } from '../../src/build/file-controller';
import { HudController } from '../../src/build/hud-controller';
import { OverlayRenderer } from '../../src/build/overlay-renderer';
import { Selection } from '../../src/build/selection';
import { SessionStore } from '../../src/build/session-store';
import { ToolManager } from '../../src/build/tool-manager';
import { BuildingTool } from '../../src/build/tools/building-tool';
import { BulldozerTool } from '../../src/build/tools/bulldozer-tool';
import { FenceTool } from '../../src/build/tools/fence-tool';
import { SelectTool } from '../../src/build/tools/select-tool';
import { TreeTool } from '../../src/build/tools/tree-tool';
import { open, press, type Harness } from './cb-b0-harness';

let h: Harness | null = null;
afterEach(() => {
  h?.close();
  h = null;
});

describe('editor composition', () => {
  test('Editor is a flat facade with composed parts, not an inheritance chain', () => {
    expect(Object.getPrototypeOf(Editor.prototype)).toBe(Object.prototype);
    h = open();
    const e = h.editor;
    expect(e.store).toBeInstanceOf(SessionStore);
    expect(e.camera).toBeInstanceOf(CameraController);
    expect(e.selectionModel).toBeInstanceOf(Selection);
    expect(e.tools).toBeInstanceOf(ToolManager);
    expect(e.overlay).toBeInstanceOf(OverlayRenderer);
    expect(e.hudView).toBeInstanceOf(HudController);
    expect(e.files).toBeInstanceOf(FileController);
    expect(e.commands).toBeInstanceOf(Commands);
  });

  test('each tool is a separate state machine selected through the manager', () => {
    h = open();
    const { editor: e } = h;
    expect(e.tools.select).toBeInstanceOf(SelectTool);
    expect(e.tools.building).toBeInstanceOf(BuildingTool);
    expect(e.tools.fence).toBeInstanceOf(FenceTool);
    expect(e.tools.tree).toBeInstanceOf(TreeTool);
    expect(e.tools.bulldozer).toBeInstanceOf(BulldozerTool);
    expect(e.tools.activeTool).toBe(e.tools.select);
    for (const [tool, cls] of [
      ['building', BuildingTool],
      ['fence', FenceTool],
      ['tree', TreeTool],
      ['bulldozer', BulldozerTool],
      ['select', SelectTool],
    ] as const) {
      e.setTool(tool);
      expect(e.tools.activeTool).toBeInstanceOf(cls);
    }
  });

  test('a fence is finished by its own Enter key handler through the tool manager', () => {
    h = open();
    press('Digit5', '5');
    expect(h.editor.tools.activeTool).toBeInstanceOf(FenceTool);
    h.editor.fenceAddPoint([10, 10]);
    h.editor.fenceAddPoint([30, 10]);
    expect(h.editor.tools.fence.drafting).toBe(true);
    press('Enter', 'Enter');
    expect(h.editor.tools.fence.drafting).toBe(false);
    expect(h.editor.fences).toHaveLength(1);
    expect(h.editor.tools.fence.fenceDraft).toBeNull();
  });
});

describe('CommandHistory', () => {
  type State = { n: number };
  const history = () =>
    new CommandHistory<State>(
      s => ({ ...s }),
      (a, b) => a.n === b.n,
      3,
    );

  test('only a changed open change becomes an undo step and redo restores it', () => {
    const hst = history();
    const a = { n: 0 };
    hst.begin(a);
    expect(hst.end({ n: 0 })).toBe(false);
    expect(hst.canUndo).toBe(false);
    hst.begin(a);
    expect(hst.end({ n: 1 })).toBe(true);
    expect(hst.undo({ n: 1 })).toEqual({ n: 0 });
    expect(hst.redo({ n: 0 })).toEqual({ n: 1 });
    expect(hst.canRedo).toBe(false);
  });

  test('cancel returns the snapshot and drops the open change', () => {
    const hst = history();
    hst.begin({ n: 4 });
    expect(hst.cancel()).toEqual({ n: 4 });
    expect(hst.inChange).toBe(false);
    expect(hst.cancel()).toBeNull();
  });

  test('the undo stack keeps at most its limit', () => {
    const hst = history();
    for (let n = 1; n <= 5; n++) {
      hst.begin({ n: n - 1 });
      hst.end({ n });
    }
    expect(hst.undo({ n: 5 })).toEqual({ n: 4 });
    expect(hst.undo({ n: 4 })).toEqual({ n: 3 });
    expect(hst.undo({ n: 3 })).toEqual({ n: 2 });
    expect(hst.undo({ n: 2 })).toBeNull();
  });
});
