// Contracts between the editor and its tools: a tool is a small state machine for one active
// instrument (select, building, fence, tree, bulldozer), driven by pointer events and plain
// commands. Tools know nothing about the DOM HUD or Babylon; they act through the host ports.
import type { LayerState } from '../../render/layers';
import type { CameraController } from '../camera-controller';
import type { Gestures } from '../edit-gestures';
import type { Pt } from '../geometry';
import type { Selection } from '../selection';
import type { SessionStore } from '../session-store';
import type { ToolOptions } from '../session';
import type { Selection as SelectionTarget, Tool } from '../editor-types';

export type PlaceLayer = 'roads' | 'ground' | 'buildings' | 'trees' | 'fences';

/** What the tool manager and the editor offer to the active tool. */
export interface ToolHost {
  readonly store: SessionStore;
  readonly selection: Selection;
  readonly camera: CameraController;
  readonly options: ToolOptions;
  readonly visible: Readonly<LayerState>;
  readonly snap: boolean;
  readonly drafting: boolean;
  readonly danger: SelectionTarget | null;
  setNotice(text: string | null): void;
  setHint(text: string | null): void;
  setDanger(target: SelectionTarget | null): void;
  clearDanger(): void;
  setHover(index: number): void;
  refresh(): void;
  snapPoint(point: Pt): [number, number];
  /** True when the layer is visible; otherwise a notice explains the refusal. */
  canPlace(layer: PlaceLayer): boolean;
}

/** One instrument of the editor. Pointer methods are optional: most tools use only some. */
export interface EditorTool {
  readonly id: Tool;
  /** The tool holds an unfinished draft (fence points, a dragged-out building). */
  readonly drafting: boolean;
  press?(host: ToolHost, point: Pt, event: PointerEvent, g: Gestures): void;
  move?(host: ToolHost, hit: Pt | null, event: PointerEvent, g: Gestures): void;
  release?(host: ToolHost, event: PointerEvent, g: Gestures): void;
  /** Right click on the map; true when the tool consumed it (no camera tilt). */
  rightClick?(host: ToolHost, event: PointerEvent, g: Gestures): boolean;
  /** Key down while this tool is active; true when it consumed the key. */
  keyDown?(host: ToolHost, event: KeyboardEvent): boolean;
  /** Drops unfinished input (Esc, switching tools, history step, a hidden layer). */
  cancel?(): void;
}
