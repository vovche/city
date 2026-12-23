import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Editor } from '../../src/build/editor';
import type { RtsCamera } from '../../src/build/rts-camera';

// CB-B0: splitting edit-mode.ts must not change a byte of the session file for the same actions.
// GOLDEN was captured from the unsplit editor with exactly this sequence.

const flat = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
const drive = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: 0, z0: 0, cell: 100, n: 6, heights: flat },
  buildings: [
    [95, 95, 105, 95, 105, 105, 95, 105, 0, 6],
    [195, 195, 205, 195, 205, 205, 195, 205, 0, 6],
    [295, 295, 305, 295, 305, 305, 295, 305, 0, 6],
  ],
};

function makeEditor(): { editor: Editor; dispose(): void } {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const rts = {
    radius: 100,
    target: { x: 0, z: 0 },
    groundPoint: (x: number, y: number) => ({ x, z: y }),
    setHeightAt() {},
    focus() {},
    update() {},
    dispose() {},
  } as unknown as RtsCamera;
  const hud = {
    render() {},
    showLabel() {},
    hideLabel() {},
    drawMap() {},
    dispose() {},
  } as unknown as ConstructorParameters<typeof Editor>[0]['hud'];
  const editor = new Editor({
    scene,
    canvas: {} as HTMLCanvasElement,
    worldHash: 'hash',
    world: {},
    driveUrl: '',
    drive: drive as never,
    ids: ['osm/1', 'osm/2', 'infill/3'],
    rts,
    hud,
  });
  editor.snap = false;
  return {
    editor,
    dispose() {
      scene.dispose();
      engine.dispose();
    },
  };
}

/** The same user actions the pointer and keys would trigger, driven through the editor API. */
export function runSequence(editor: Editor): void {
  editor.select(0);
  editor.nudge(3, -2);
  editor.rotateStep(1);
  editor.setColour('roof', 'roof_green');
  editor.setBaseSize(0, 12, 9);
  editor.select(1);
  editor.removeSelected();
  editor.startBuilding([150, 150]);
  editor.dragBuilding([162, 150]);
  editor.endBuilding();
  editor.fenceAddPoint([10, 10]);
  editor.fenceAddPoint([30, 10]);
  editor.fenceAddPoint([30, 30]);
  editor.fenceFinish();
  editor.plantTree([50, 50]);
  editor.undo();
  editor.redo();
  editor.select(2);
  editor.removeSelected();
}

const GOLDEN =
  '{\n "format": "bell-okhtyrka.edits",\n "version": 1,\n "base": {\n  "worldHash": "hash"\n },\n "buildings": [\n  {\n   "id": "infill/3",\n   "remove": true\n  },\n  {\n   "id": "osm/1",\n   "dx": 3,\n   "dz": -2,\n   "yaw": 0.262,\n   "length": 1.2,\n   "width": 0.9,\n   "roof": "roof_green"\n  },\n  {\n   "id": "osm/2",\n   "remove": true\n  }\n ],\n "added": [\n  {\n   "id": "edit/1",\n   "x": 156,\n   "z": 150,\n   "yaw": 0,\n   "length": 12,\n   "width": 9,\n   "levels": 1,\n   "wall": "house_brick_red",\n   "roof": "roof_red"\n  }\n ],\n "fences": [\n  {\n   "id": "f/1",\n   "pts": [\n    [\n     10,\n     10\n    ],\n    [\n     30,\n     10\n    ],\n    [\n     30,\n     30\n    ]\n   ],\n   "type": "fence_wood",\n   "height": 1.3\n  }\n ],\n "trees": [\n  {\n   "id": "t/1",\n   "op": "add",\n   "x": 50,\n   "z": 50,\n   "kind": "oak"\n  }\n ]\n}\n';

describe('CB-B0 session bytes', () => {
  test('the same action sequence gives the same file bytes as before the split', () => {
    const { editor, dispose } = makeEditor();
    runSequence(editor);
    const text = editor.fileText();
    dispose();
    expect(text).toBe(GOLDEN);
  });
});
