// Shared types, constants and small helpers of the city editor (`Editor` and its parts, the HUD,
// the input layer). Kept free of any editor class so every module can import it without a cycle.
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { LayerController } from '../render/layers';
import type { DriveSurface } from '../drive/drive';
import type { LoadedPackage, TileBudgetHeatmap } from './tile-budget';
import type { Issue } from './issues';
import type { EditHud } from './hud-types';
import type { RtsCamera } from './rts-camera';
import type { EditSession, AddedBuilding, Fence, TreeEdit } from './session';

export const OLD_PACKAGE_TEXT =
  'Пакет світу старий: у world.json немає buildingIds. Переберіть пакет генератором.';
export const LENGTH_MISMATCH_TEXT =
  'Пакет неузгоджений: buildingIds у world.json і buildings у drive.json різної довжини.';
export const EDIT_FILE_NAME = 'okhtyrka.edits';
/** First view: the centre of the town. */
export const START_X = 560;
export const START_Z = 560;
/** Pointer travel that makes a press a drag rather than a click, pixels. */
export const CLICK_PX = 4;
/** Q/E on a selected building: radians per second (Shift: fine step). */
export const ROTATE_RAD_PER_SECOND = 0.8;
export const FINE_ROTATE_RAD_PER_SECOND = 0.08;
export const MAX_STEP_S = 0.1;
/** A tree planted by dragging is at least this far from the previous one, metres. */
export const TREE_SPACING_M = 4;
/** Reach of a click around a fence line, metres (grows with the zoom like the selection band). */
export const FENCE_PICK_M = 1.2;
/** Draft of a new building smaller than this becomes a click (the panel's size is used). */
export const DRAG_MIN_M = 3;

export interface BuildMode {
  /** Ground point the camera looks at; the city stream follows it. */
  position(): { x: number; z: number };
  /** Brings the camera to a place picked on the city map or typed as coordinates. */
  goTo(x: number, z: number): void;
  update(dt: number): void;
  dispose(): void;
  /** True while Escape has something to cancel here: a window, a draft, a selection, a tour. */
  usesEscape(): boolean;
  /** Read/drive hooks for `__bell.build`; a closed editor answers with empty values. */
  api: BuildApi;
}

/** What `__bell.build` exposes (see `src/debug/bell-debug.ts`). */
export interface BuildApi {
  category(): string;
  setCategory(id: string): void;
  tool(): string;
  stats(): { buildings: number; roadsKm: number; changes: number; saved: boolean } | null;
  sessionText(): string;
  session(): EditSession | null;
  issues(): Issue[];
  budget(): TileBudgetHeatmap | null;
}

export interface BuildOptions {
  visibility?: Pick<LayerController, 'get' | 'set' | 'onChange'>;
  scene: Scene;
  canvas: HTMLCanvasElement;
  /** sha256 of world.json as the client computes it; null when unavailable. */
  worldHash: string | null;
  /** world.json of the package. */
  world: {
    buildingIds?: unknown;
    buildingAddresses?: unknown;
    preview?: { baseWorldHash?: unknown };
  };
  driveUrl: string;
  /** The exact manifest used for streaming, even if another package is published mid-session. */
  cityPackage?: LoadedPackage;
}

export interface EditorOptions extends BuildOptions {
  drive: DriveSurface;
  applied?: EditSession;
  ids: (string | null)[];
  rts: RtsCamera;
  hud: EditHud;
}

/** Outcome of the save confirmation dialog. */
export type SaveResult = 'saved' | 'bad-password' | 'cancelled' | 'inactive';

/** What is selected: a building of the package (by row index) or an object the session placed. */
export type Selection = { kind: 'building'; index: number } | { kind: 'placed'; id: string };

export type Tool =
  'road' | 'zone' | 'select' | 'building' | 'fence' | 'tree' | 'brush' | 'clear' | 'bulldozer';

/** Picks for the placing tools; the properties panel edits these. */
export interface Placed {
  added: AddedBuilding[];
  fences: Fence[];
  trees: TreeEdit[];
}

/** Client pixel of a world point, or null when it is behind the camera. */
export function projectPoint(scene: Scene, rts: RtsCamera, x: number, y: number, z: number) {
  const engine = scene.getEngine();
  const p = Vector3.Project(
    new Vector3(x, y, z),
    Matrix.Identity(),
    rts.camera.getTransformationMatrix(),
    rts.camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight()),
  );
  return p.z < 0 || p.z > 1 ? null : { x: p.x, y: p.y };
}
