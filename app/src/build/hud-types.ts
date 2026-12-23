// Types of the city builder HUD: what the editor tells it (`EditHudModel`) and what it can ask for
// (`EditHudHandlers`).
import type { BookmarkId } from './city-camera';
import type { CityViewMode } from '../render/city-view';
import type { CategoryId } from './categories';
import type { LayerId } from '../render/layer-families';
import type { MapFrame } from './minimap';
import type { Pt } from './geometry';
import type { Issue } from './issues';
import type { PlanAction, RoadPanel, ZonePanel, NaturePanel } from './tools/plan-types';
import type { SaveResult, Tool } from './editor-types';
import type { AddedBuilding, Fence, ToolOptions, TreeEdit } from './session';
import type { BuildStats } from './stats';

export interface EditSelection {
  kind: 'building' | 'placed';
  /** street and number of a base building; null when the data has none */
  address: string | null;
  id: string;
  dx: number;
  dz: number;
  yaw: number;
  removed: boolean;
  /** size multipliers of the base outline; 1 for a placed object */
  length: number;
  width: number;
  /** long and short side of the base outline, metres; null for a placed object */
  baseLength: number | null;
  baseWidth: number | null;
  /** session colours; null = the world's own */
  wall: string | null;
  roof: string | null;
  added: AddedBuilding | null;
  fence: Fence | null;
  tree: TreeEdit | null;
}

export interface EditHudModel {
  /** null while the package is usable */
  problem: string | null;
  plan: RoadPanel | ZonePanel | NaturePanel | null;
  issues: readonly Issue[];
  hasBlueprint: boolean;
  drafting: boolean;
  tool: Tool;
  demolition?: string;
  /** active category of the bottom bar */
  category: CategoryId;
  /** numbers of the top ribbon */
  stats: BuildStats;
  options: ToolOptions;
  selection: EditSelection | null;
  counts: { buildings: number; added: number; fences: number; trees: number };
  /** ids of edited buildings standing on a carriageway */
  conflicts: string[];
  canUndo: boolean;
  canRedo: boolean;
  /** objects selected together with the primary one */
  groupSize: number;
  notice: string | null;
  /** what a tool waits for; null when nothing is being drawn */
  hint: string | null;
  /** the session differs from the last saved (or imported) file */
  unsaved: boolean;
  /** the save window is open: one line per change the file will carry */
  saveReview: readonly string[] | null;
  /** camera height above the ground under its target, metres */
  altitudeM: number;
  /** visibility layers (same switches as the settings dialog) */
  layers: Readonly<Record<LayerId, boolean>>;
  /** view-only hidden objects (H / Alt+H) */
  hiddenCount: number;
  /** height slice above terrain, metres; null = off */
  sliceM: number | null;
  /** active scene view (reality / urban planning / blueprint) */
  viewMode: CityViewMode;
}

export interface EditHud {
  root: HTMLElement;
  analysisHost?: HTMLElement;
  /** The floating id label of the selected object. */
  label: HTMLElement;
  render(model: EditHudModel): void;
  showLabel(text: string, clientX: number, clientY: number): void;
  hideLabel(): void;
  /** Live camera altitude badge (updated between full HUD renders during a bookmark fade). */
  setAltitude?(text: string): void;
  /**
   * North-up minimap: the package map, the frame of what the camera sees now and a dot per
   * changed object. `view` is the camera's ground quad (empty = hidden).
   */
  drawMap(map: EditMapState): void;
  dispose(keepView?: boolean): void;
}

export interface EditMapState {
  frame: MapFrame;
  view: readonly Pt[];
  dots: readonly { x: number; z: number; hex: string }[];
}

export interface EditHudHandlers {
  /** Opens the save window; nothing is written until `confirmSave`. */
  save(): void;
  planAction(action: PlanAction): void;
  focusIssue(issue: Issue): void;
  focusChanges(): void;
  /** The password-confirmed download of the session file. */
  confirmSave(password: string): SaveResult;
  cancelSave(): void;
  rotateStep(sign: 1 | -1): void;
  nudge(dx: number, dz: number): void;
  focusSelected(): void;
  /** Centres the camera on a world point (a click on the minimap). */
  moveTo(x: number, z: number): void;
  resetTransform(): void;
  resetSize(): void;
  importFile(file: File): void;
  undo(): void;
  redo(): void;
  removeSelected(): void;
  setTool(tool: Tool): void;
  /** Starts the first tool in the chosen category. */
  setCategory(id: string): void;
  setOption<K extends keyof ToolOptions>(key: K, value: ToolOptions[K]): void;
  /** Base building: new long and short side in metres. */
  setBaseSize(lengthM: number, widthM: number): void;
  /** `null` returns the colour to the world's own. */
  setColour(field: 'wall' | 'roof', name: string | null): void;
  patchAdded(patch: Partial<Omit<AddedBuilding, 'id'>>): void;
  patchFence(patch: Partial<Omit<Fence, 'id' | 'pts'>>): void;
  patchTree(patch: Partial<Omit<TreeEdit, 'id' | 'op'>>): void;
  /** F1-F4 camera height bookmarks. */
  goBookmark(id: BookmarkId): void;
  /** Visibility layer toggle from the editor panel. */
  setLayer(id: LayerId, on: boolean): void;
  /** Height slice above terrain; null turns it off. */
  setSlice(heightM: number | null): void;
  /** Alt+H: unhide every object hidden with H. */
  showAllHidden(): void;
  /** Switch the three views of the scene. */
  setViewMode(mode: CityViewMode): void;
}
