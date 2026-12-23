// Tool manager: the active instrument, the bottom-bar category and its picks, notices and hints,
// plus the shared bulldozer target. Each tool lives in `tools/` and is a small state machine.
import { LAYER_LABELS } from '../render/layer-families';
import type { LayerState } from '../render/layers';
import { categoryOfTool, defaultTool, DEFAULT_CATEGORY, type CategoryId } from './categories';
import type { CameraController } from './camera-controller';
import type { Gestures } from './edit-gestures';
import type { Pt } from './geometry';
import type { Selection } from './selection';
import type { ToolOptions } from './session';
import { PROJECTS } from './building-projects';
import { TOOL_OPTIONS } from './tool-options';
import type { SessionStore } from './session-store';
import type { Selection as SelectionTarget, Tool } from './editor-types';
import { BuildingTool } from './tools/building-tool';
import { BulldozerTool } from './tools/bulldozer-tool';
import { FenceTool } from './tools/fence-tool';
import { RoadTool } from './tools/road-tool';
import { ZoneTool } from './tools/zone-tool';
import type { PlanAction } from './tools/plan-types';
import { SelectTool } from './tools/select-tool';
import { NatureTool } from './tools/nature-tool';
import { TreeTool } from './tools/tree-tool';
import type { EditorTool, PlaceLayer, ToolHost } from './tools/types';

export interface ToolManagerDeps {
  store: SessionStore;
  selection: Selection;
  camera: CameraController;
  visible(): Readonly<LayerState>;
  snap(): boolean;
  setHover(index: number): void;
  refresh(): void;
}

export class ToolManager implements ToolHost {
  readonly road = new RoadTool();
  readonly zone = new ZoneTool();
  readonly select = new SelectTool();
  readonly building = new BuildingTool();
  readonly fence = new FenceTool();
  readonly tree = new TreeTool();
  readonly brush = new NatureTool('brush');
  readonly clear = new NatureTool('clear');
  readonly bulldozer = new BulldozerTool();
  options: ToolOptions = { ...TOOL_OPTIONS };
  tool: Tool = 'select';
  category: CategoryId = DEFAULT_CATEGORY;
  notice: string | null = null;
  hint: string | null = null;
  private dangerTarget: SelectionTarget | null = null;
  private readonly byId: Record<Tool, EditorTool>;

  constructor(private readonly d: ToolManagerDeps) {
    this.byId = {
      road: this.road,
      zone: this.zone,
      select: this.select,
      building: this.building,
      fence: this.fence,
      tree: this.tree,
      brush: this.brush,
      clear: this.clear,
      bulldozer: this.bulldozer,
    };
  }

  get activeTool(): EditorTool {
    return this.byId[this.tool];
  }

  get store(): SessionStore {
    return this.d.store;
  }

  get selection(): Selection {
    return this.d.selection;
  }

  get camera(): CameraController {
    return this.d.camera;
  }

  get visible(): Readonly<LayerState> {
    return this.d.visible();
  }

  get snap(): boolean {
    return this.d.snap();
  }

  get drafting(): boolean {
    return (
      this.building.buildingDraft !== null ||
      this.fence.fenceDraft !== null ||
      this.road.drafting ||
      this.zone.drafting ||
      !!this.nature?.drafting
    );
  }

  /** Escape would change something in the tools. */
  get cancellable(): boolean {
    return this.drafting || !!this.road.selected || !!this.zone.selected;
  }

  get nature() {
    return this.tool === 'brush' || this.tool === 'clear' ? this[this.tool] : null;
  }
  get planning() {
    return this.tool === 'road' || this.tool === 'zone' || !!this.nature;
  }
  get planPanel() {
    if (this.nature) return this.nature.panel(this);
    return this.tool === 'road'
      ? this.road.panel(this)
      : this.tool === 'zone'
        ? this.zone.panel(this)
        : null;
  }
  planAction(action: PlanAction): void {
    if (
      action.type === 'preset' &&
      this.tool === 'building' &&
      !this.drafting &&
      !this.store.session.inChange
    ) {
      const { length, width, levels, wall, roof } = PROJECTS[action.project];
      this.options = { ...this.options, length, width, levels, wall, roof };
      this.selection.select(null);
      this.refresh();
      return;
    }
    if (this.tool === 'road') this.road.action(this, action);
    if (this.tool === 'zone') this.zone.action(this, action);
    this.nature?.action(this, action);
  }

  get danger(): SelectionTarget | null {
    return this.dangerTarget;
  }

  get buildingDraft() {
    return this.building.buildingDraft;
  }

  get fenceDraft() {
    return this.fence.fenceDraft;
  }

  get fenceCursor(): Pt | null {
    return this.fence.fenceCursor;
  }

  setNotice(text: string | null): void {
    this.notice = text;
  }

  setHint(text: string | null): void {
    this.hint = text;
  }

  setDanger(target: SelectionTarget | null): void {
    this.dangerTarget = target;
  }

  clearDanger(): void {
    this.dangerTarget = null;
    this.bulldozer.plan = null;
  }

  setHover(index: number): void {
    this.d.setHover(index);
  }

  refresh(): void {
    this.d.refresh();
  }

  /** Ground point snapped to 1 m (when the snap is on). */
  snapPoint(point: Pt): [number, number] {
    return this.snap ? [Math.round(point[0]), Math.round(point[1])] : [point[0], point[1]];
  }

  /** True when the layer is visible; otherwise a notice explains why nothing is placed. */
  canPlace(layer: PlaceLayer): boolean {
    if (this.visible[layer]) return true;
    this.notice = `Щоб розмістити об’єкт, увімкніть шар «${LAYER_LABELS[layer]}».`;
    this.refresh();
    return false;
  }

  setTool(tool: Tool): void {
    if (this.store.session.inChange && tool !== this.tool) return;
    this.tool = tool;
    if (tool !== 'select') {
      this.selection.select(null);
      this.setHover(-1);
    }
    this.category = categoryOfTool(tool);
    this.cancelDrafts();
    this.hint = null;
    this.clearDanger();
    this.refresh();
  }

  /** Unknown ids leave the current tool, draft and feedback intact. */
  setCategory(id: string): boolean {
    const tool = defaultTool(id);
    if (tool === null) return false;
    this.notice = null;
    this.setTool(tool);
    return true;
  }

  setOption<K extends keyof ToolOptions>(key: K, value: ToolOptions[K]): void {
    this.options[key] = value;
    this.refresh();
  }

  /** Drops unfinished input in every tool (Esc, tool switch, history, a hidden layer). */
  cancelDrafts(): void {
    this.clearDanger();
    this.building.cancel();
    this.fence.cancel();
    this.tree.cancel();
    this.brush.cancel();
    this.clear.cancel();
    this.road.cancel();
    this.zone.cancel();
    this.hint = null;
  }

  // --- pointer dispatch ------------------------------------------------------

  pointerDown(point: Pt, event: PointerEvent, g: Gestures): void {
    this.activeTool.press?.(this, point, event, g);
  }

  pointerMove(hit: Pt | null, event: PointerEvent, g: Gestures): void {
    this.activeTool.move?.(this, hit, event, g);
  }

  pointerUp(event: PointerEvent, g: Gestures): void {
    // Selection gestures finish whatever tool is active (a tool switch mid-drag must not strand them).
    this.select.release(this, event, g);
    if (this.activeTool !== this.select) this.activeTool.release?.(this, event, g);
    g.treeRun = false;
    g.pan = null;
    g.look = null;
  }

  rightClick(event: PointerEvent, g: Gestures): boolean {
    return this.activeTool.rightClick?.(this, event, g) ?? false;
  }

  keyDown(event: KeyboardEvent): boolean {
    return this.activeTool.keyDown?.(this, event) ?? false;
  }

  // --- plain command entry points (tests, HUD and the old public Editor API) ---

  startBuilding(point: Pt): void {
    this.building.startBuilding(this, point);
  }

  dragBuilding(point: Pt): void {
    this.building.dragBuilding(this, point);
  }

  endBuilding(): void {
    this.building.endBuilding(this);
  }

  fenceAddPoint(point: Pt): void {
    this.fence.fenceAddPoint(this, point);
  }

  fenceUndoPoint(): void {
    this.fence.fenceUndoPoint(this);
  }

  fenceFinish(): void {
    this.fence.fenceFinish(this);
  }

  fenceCancel(): void {
    this.fence.fenceCancel(this);
  }

  fencePreview(point: Pt | null): void {
    this.fence.fencePreview(this, point);
  }

  plantTree(point: Pt): boolean {
    return this.tree.plantTree(this, point);
  }

  treeRunStart(): void {
    this.tree.treeRunStart();
  }

  bulldoze(point: Pt): boolean {
    return this.bulldozer.bulldoze(this, point);
  }

  hoverDanger(point: Pt | null): void {
    this.bulldozer.hoverDanger(this, point);
  }
}
