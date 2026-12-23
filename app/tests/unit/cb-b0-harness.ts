// Shared fixture of the CB-B0 tests: an `Editor` on a null engine with the production input layer
// attached to a minimal event bus (there is no DOM in bun).
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { attachLayers, type LayerController, type LayerState } from '../../src/render/layers';
import { Editor } from '../../src/build/editor';
import { attachEditInput, type EditInput } from '../../src/build/edit-input';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { DriveSurface } from '../../src/drive/drive';
import type { RtsCamera } from '../../src/build/rts-camera';
import type { EditHudModel } from '../../src/build/hud-types';

type Handler = (event: unknown) => void;
const bus = new Map<string, Handler[]>();
const add = (type: string, fn: Handler): void => {
  bus.set(type, [...(bus.get(type) ?? []), fn]);
};
const remove = (type: string, fn: Handler): void => {
  bus.set(
    type,
    (bus.get(type) ?? []).filter(h => h !== fn),
  );
};
export const emit = (type: string, event: Record<string, unknown>): void => {
  const e = { type, preventDefault() {}, stopImmediatePropagation() {}, ...event };
  for (const h of bus.get(type) ?? []) h(e);
};

class FakeElement {
  tagName = 'DIV';
}
const GLOBALS = ['document', 'addEventListener', 'removeEventListener', 'HTMLElement'];
const saved: Record<string, unknown> = {};

export const canvas = {
  setPointerCapture() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 600 }),
} as unknown as HTMLCanvasElement;
export const HOUSE = 'osm/1';
export const OTHER = 'osm/2';
const flat = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
/** Two 10 x 10 m houses centred on (100, 100) and (200, 200); a road 100 m long. */
export const DRIVE = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: 0, z0: 0, cell: 100, n: 6, heights: flat },
  buildings: [
    [95, 95, 105, 95, 105, 105, 95, 105, 0, 6],
    [195, 195, 205, 195, 205, 205, 195, 205, 0, 6],
  ],
  roads: [
    [
      'residential',
      [
        [0, 0],
        [60, 0],
        [60, 80],
      ],
    ],
  ],
} satisfies DriveSurface;

export interface Harness {
  editor: Editor;
  scene: Scene;
  visibility: LayerController;
  input: EditInput;
  hudModels: EditHudModel[];
  close(): void;
}

/** The pointer position is the ground point: client (x, y) = world (x, z). */
export function open(
  ids: (string | null)[] = [HOUSE, OTHER],
  initial: Partial<LayerState> = {},
  options: Partial<
    Pick<ConstructorParameters<typeof Editor>[0], 'drive' | 'applied' | 'worldHash' | 'cityPackage'>
  > = {},
): Harness {
  for (const name of GLOBALS) saved[name] = (globalThis as Record<string, unknown>)[name];
  Object.assign(globalThis, {
    document: { addEventListener: add, removeEventListener: remove },
    addEventListener: add,
    removeEventListener: remove,
    HTMLElement: FakeElement,
  });
  bus.clear();
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const rts = {
    alpha: 0,
    camera: Object.assign(new FreeCamera('test', new Vector3(0, 100, 0), scene), {
      fov: (55 * Math.PI) / 180,
    }),
    radius: 100,
    target: { x: 0, z: 0 },
    groundPoint: (x: number, y: number) => ({ x, z: y }),
    setHeightAt() {},
    dragPan() {},
    dragTilt() {},
    zoom() {},
    focus() {},
    update() {},
    dispose() {},
  } as unknown as RtsCamera;
  const hudModels: EditHudModel[] = [];
  const hud = {
    render(model: EditHudModel) {
      hudModels.push(model);
    },
    showLabel() {},
    hideLabel() {},
    drawMap() {},
    dispose() {},
  } as unknown as ConstructorParameters<typeof Editor>[0]['hud'];
  const visibility = attachLayers(scene, { initial });
  const editor = new Editor({
    visibility,
    scene,
    canvas,
    worldHash: null,
    world: {},
    driveUrl: '',
    drive: DRIVE,
    ...options,
    ids,
    rts,
    hud,
  });
  editor.snap = false;
  const input = attachEditInput(canvas, rts, editor);
  return {
    editor,
    scene,
    visibility,
    input,
    hudModels,
    close() {
      input.detach();
      editor.dispose();
      visibility.dispose();
      scene.dispose();
      engine.dispose();
      Object.assign(globalThis, saved);
    },
  };
}

export const pointer = (
  type: string,
  x: number,
  y: number,
  extra: Record<string, unknown> = {},
): void =>
  emit(type, { target: canvas, clientX: x, clientY: y, button: 0, pointerId: 1, ...extra });
export const click = (x: number, y: number): void => {
  pointer('pointerdown', x, y);
  pointer('pointerup', x, y);
};
/** A key press as the browser reports it: `code` plus the character in `key`. */
export const press = (code: string, key: string, extra: Record<string, unknown> = {}): void => {
  emit('keydown', { code, key, target: null, ...extra });
  emit('keyup', { code, key, target: null, ...extra });
};
