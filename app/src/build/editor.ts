// The city editor: one facade assembled by composition from the session store, selection,
// camera, overlay renderer, HUD, file controller, commands and the tool manager. It keeps the
// public API of the old inheritance chain so tests and the debug hook see the same object.
import { allLayersOn, type LayerState } from '../render/layers';
import {
  getHeightfieldState,
  heightfieldTopAt,
  type CityHeightfield,
} from '../render/city-heightfield';
import { attachEditorViewPlugins, type EditorViewPlugins } from '../render/editor-view-plugins';
import { BUILDING_MASK_MAX, setHiddenBuildingMask } from '../render/building-mask';
import { clampSlice, setViewSlice } from '../render/view-clip';
import {
  DEFAULT_CITY_VIEW_MODE,
  cityViewMode,
  setCityViewMode,
  type CityViewMode,
} from '../render/city-view';
import type { LayerId } from '../render/layer-families';
import { AnalysisLayers } from './analysis-layers';
import { CameraController } from './camera-controller';
import { Commands } from './commands';
import { FileController } from './file-controller';
import { HudController } from './hud-controller';
import { OverlayRenderer } from './overlay-renderer';
import { Selection } from './selection';
import { SessionStore } from './session-store';
import { ToolManager } from './tool-manager';
import { ViewState } from './view-state';
import type { BookmarkId } from './city-camera';
import type {
  BuildApi,
  EditorOptions,
  SaveResult,
  Selection as SelectionTarget,
  Tool as ToolId,
} from './editor-types';
import type { CategoryId } from './categories';
import { FINE_ROTATE_RAD_PER_SECOND, MAX_STEP_S, ROTATE_RAD_PER_SECOND } from './editor-types';
import type { Pt, Quad } from './geometry';
import type { FootprintEdit } from './geometry';
import type { AddedBuilding, Fence, ToolOptions, TreeEdit } from './session';
import type { BuildStats } from './stats';
import type { RoadConflict } from './roads';

/** Highest camera level after jumping to a place, m. */
const PLACE_ALTITUDE_M = 250;

export class Editor {
  readonly store: SessionStore;
  readonly camera: CameraController;
  readonly selectionModel: Selection;
  readonly tools: ToolManager;
  readonly overlay: OverlayRenderer;
  readonly analysis: AnalysisLayers;
  readonly hudView: HudController;
  readonly files: FileController;
  readonly commands: Commands;
  readonly view: ViewState;
  private readonly viewPlugins: EditorViewPlugins;

  /** Keyboard codes held right now; fed by `attachEditInput`. */
  keys: ReadonlySet<string> = new Set();
  /** Positions snap to a 1 m grid. */
  snap = true;
  /** Base building under the pointer, or -1. */
  hovered = -1;
  /** Stop the gestures whose own target became hidden, before it can move again. */
  stopGesture?: (hidden: readonly ('buildings' | 'trees' | 'fences')[]) => void;
  onDispose: (() => void) | null = null;

  private readonly o: EditorOptions;
  get context(): Readonly<EditorOptions> {
    return this.o;
  }
  private visible: Readonly<LayerState>;
  private readonly offLayers: (() => void) | undefined;
  private dirty = true;
  private bandScale = 0;

  /** Hooks for `__bell.build` (tests and agents). */
  readonly api: BuildApi;
  /** Asks before the tab closes with changes that never reached a file. */
  readonly guardUnsaved = (event: BeforeUnloadEvent): void => {
    if (!this.unsaved) return;
    event.preventDefault();
  };

  constructor(
    o: EditorOptions,
    _input?: { keys: ReadonlySet<string>; centre(): [number, number] },
    store = new SessionStore(o),
    heightfield: CityHeightfield | undefined = getHeightfieldState(o.scene),
  ) {
    this.o = o;
    this.visible = o.visibility?.get() ?? allLayersOn();
    this.store = store;
    const terrain = this.store.heightAt;
    const topAt = (x: number, z: number): number => {
      const top = heightfield ? heightfieldTopAt(heightfield.meta, heightfield.rgba, x, z) : null;
      const ground = terrain(x, z);
      return top === null ? ground : Math.max(ground, top);
    };
    this.camera = new CameraController(o.rts, terrain, topAt);
    this.view = new ViewState();
    this.selectionModel = new Selection({
      store: this.store,
      camera: this.camera,
      visible: () => this.visible,
      snapPoint: point => this.snapPoint(point),
      isHidden: target => this.view.isHidden(target),
      refresh: () => this.refresh(),
    });
    this.tools = new ToolManager({
      store: this.store,
      selection: this.selectionModel,
      camera: this.camera,
      visible: () => this.visible,
      snap: () => this.snap,
      setHover: index => this.setHover(index),
      refresh: () => this.refresh(),
    });
    this.viewPlugins = attachEditorViewPlugins(o.scene);
    this.overlay = new OverlayRenderer({
      scene: o.scene,
      store: this.store,
      selection: this.selectionModel,
      tools: this.tools,
      camera: this.camera,
      view: this.view,
    });
    this.analysis = new AnalysisLayers(
      o.scene,
      this.store,
      this.camera,
      o.cityPackage,
      o.hud.analysisHost,
    );
    setCityViewMode(o.scene, DEFAULT_CITY_VIEW_MODE);
    this.overlay.setViewMode(DEFAULT_CITY_VIEW_MODE);
    this.files = new FileController({
      store: this.store,
      selection: this.selectionModel,
      tools: this.tools,
      conflicts: () => this.store.plan.diagnostics.conflicts,
      onSessionChange: () => this.pruneHidden(),
      refresh: () => this.refresh(),
    });
    this.hudView = new HudController({
      hud: o.hud,
      canvas: o.canvas,
      scene: o.scene,
      store: this.store,
      selection: this.selectionModel,
      tools: this.tools,
      camera: this.camera,
      overlay: this.overlay,
      view: this.view,
      visible: () => this.visible,
      saveReview: () => (this.files.saveReview ? this.store.saveLines : null),
    });
    this.commands = new Commands({
      store: this.store,
      selection: this.selectionModel,
      camera: this.camera,
      getSnap: () => this.snap,
      setSnap: on => {
        this.snap = on;
      },
      setNotice: text => this.tools.setNotice(text),
      refresh: () => this.refresh(),
    });
    this.api = {
      category: () => this.category,
      setCategory: id => void this.setCategory(id),
      tool: () => this.tool,
      stats: () => ({ ...this.stats(), saved: !this.unsaved }),
      sessionText: () => this.fileText(),
      session: () => structuredClone(this.session.value),
      issues: () => structuredClone(this.store.plan.diagnostics.issues),
      budget: () => structuredClone(this.analysis.budget.current()),
    };
    this.offLayers = o.visibility?.onChange(state => {
      const previous = this.visible;
      this.visible = state;
      const hidden = (['buildings', 'trees', 'fences'] as const).filter(
        id => previous[id] && !state[id],
      );
      if (hidden.length > 0) this.stopGesture?.(hidden);
      this.selectionModel.retainVisible();
      if (!state.buildings) this.setHover(-1);
      if (
        (!state.buildings && this.tools.building.buildingDraft) ||
        (!state.fences && this.tools.fence.fenceDraft) ||
        (!state.trees && !!this.tools.nature) ||
        (!state.roads && this.tool === 'road') ||
        (!state.ground && this.tool === 'zone')
      ) {
        this.tools.cancelDrafts();
        this.tools.setHint(null);
      }
      this.tools.clearDanger();
      this.refresh();
    });
  }

  // --- state exposed for the input layer, HUD and tests ----------------------

  get session() {
    return this.store.session;
  }
  get base(): Quad[] {
    return this.store.base;
  }
  get centres(): Pt[] {
    return this.store.centres;
  }
  get addresses(): (string | null)[] {
    return this.store.addresses;
  }
  get added(): AddedBuilding[] {
    return this.store.added;
  }
  get fences(): Fence[] {
    return this.store.fences;
  }
  get trees(): TreeEdit[] {
    return this.store.trees;
  }
  get conflicts(): Map<string, RoadConflict> {
    return this.overlay.conflicts;
  }
  get savedText(): string | null {
    return this.store.savedText;
  }
  set savedText(text: string | null) {
    this.store.savedText = text;
  }
  get unsaved(): boolean {
    return this.store.unsaved;
  }
  get saveLines(): string[] {
    return this.store.saveLines;
  }
  get selection(): SelectionTarget | null {
    return this.selectionModel.primary;
  }
  set selection(value: SelectionTarget | null) {
    this.selectionModel.primary = value;
  }
  get selected(): number {
    return this.selectionModel.selected;
  }
  get group(): SelectionTarget[] {
    return this.selectionModel.group;
  }
  set group(value: SelectionTarget[]) {
    this.selectionModel.group = value;
  }
  get groupSize(): number {
    return this.selectionModel.groupSize;
  }
  get boxPreview(): Pt[] | null {
    return this.selectionModel.boxPreview;
  }
  set boxPreview(value: Pt[] | null) {
    this.selectionModel.boxPreview = value;
  }
  get tool(): ToolId {
    return this.tools.tool;
  }
  set tool(value: ToolId) {
    this.tools.tool = value;
  }
  get category() {
    return this.tools.category;
  }
  set category(value: CategoryId) {
    this.tools.category = value;
  }
  get options() {
    return this.tools.options;
  }
  get notice(): string | null {
    return this.tools.notice;
  }
  set notice(text: string | null) {
    this.tools.setNotice(text);
  }
  get hint(): string | null {
    return this.tools.hint;
  }
  set hint(text: string | null) {
    this.tools.setHint(text);
  }
  get danger(): SelectionTarget | null {
    return this.tools.danger;
  }
  set danger(target: SelectionTarget | null) {
    this.tools.setDanger(target);
  }
  get drafting(): boolean {
    return this.tools.drafting;
  }
  /** A picked place is shown from close enough to recognise it. */
  goTo(x: number, z: number): void {
    this.camera.focus(x, z, Math.min(this.camera.altitude, PLACE_ALTITUDE_M));
  }
  usesEscape(): boolean {
    return this.saveWindowOpen || this.selection !== null || this.tools.cancellable;
  }
  get saveWindowOpen(): boolean {
    return this.files.saveReview;
  }

  // --- queries forwarded to the store ----------------------------------------

  idAt(index: number): string {
    return this.store.idAt(index);
  }
  addressOf(index: number): string | null {
    return this.store.addressOf(index);
  }
  fileText(): string {
    return this.store.fileText();
  }
  stats(): BuildStats {
    return this.store.stats();
  }
  editOf(index: number): FootprintEdit {
    return this.store.editOf(index);
  }
  editOfSelection() {
    return this.store.editOfSelection(this.selectionModel.primary);
  }
  isRemoved(index: number): boolean {
    return this.store.isRemoved(index);
  }
  current(): Quad[] {
    return this.store.current();
  }
  addedById(id: string): AddedBuilding | undefined {
    return this.store.addedById(id);
  }
  fenceById(id: string): Fence | undefined {
    return this.store.fenceById(id);
  }
  treeById(id: string): TreeEdit | undefined {
    return this.store.treeById(id);
  }
  addedQuad(a: AddedBuilding): Quad {
    return this.store.addedQuad(a);
  }

  // --- selection and camera helpers ------------------------------------------

  pick(point: Pt): SelectionTarget | null {
    return this.selectionModel.pick(point);
  }
  pickPlaced(point: Pt): SelectionTarget | null {
    return this.selectionModel.pickPlaced(point);
  }
  targets(): SelectionTarget[] {
    return this.selectionModel.targets();
  }
  select(selection: SelectionTarget | number | null, toggle = false): void {
    this.selectionModel.select(selection, toggle);
  }
  selectInBox(a: Pt, b: Pt): number {
    return this.selectionModel.selectInBox(a, b);
  }
  isSelected(selection: SelectionTarget): boolean {
    return this.selectionModel.isSelected(selection);
  }
  beginGroupDrag(): void {
    this.selectionModel.beginGroupDrag();
  }
  groupDrag(primaryIndex: number, dx: number, dz: number): void {
    this.selectionModel.groupDrag(primaryIndex, dx, dz);
  }
  groupDragPlaced(id: string): void {
    this.selectionModel.groupDragPlaced(id);
  }
  movePlaced(id: string, point: Pt): void {
    this.selectionModel.movePlaced(id, point);
  }
  canRotate(): boolean {
    return this.selectionModel.canRotate();
  }
  selectionCentre(): Pt {
    return this.selectionModel.selectionCentre();
  }
  moveTo(x: number, z: number): void {
    this.camera.moveTo(x, z);
  }
  /** Camera height above the ground under its target, metres. */
  get altitudeM(): number {
    return this.camera.altitude;
  }
  /** Active editor view: reality, urban planning palette or blueprint. */
  get viewMode(): CityViewMode {
    return cityViewMode(this.o.scene);
  }
  setViewMode(mode: CityViewMode): void {
    if (this.viewMode === mode) return;
    setCityViewMode(this.o.scene, mode);
    this.overlay.setViewMode(mode);
    this.analysis.setPalette(mode);
    this.refresh();
  }
  /** Restore the shared scene, including masks that must be resolved using the current package's row ids. */
  bindView(mode: CityViewMode): void {
    this.camera.bindTerrain();
    this.setViewMode(mode);
    setViewSlice(this.o.scene, this.sliceM);
    this.afterHiddenChange();
  }
  /** F1-F4 camera altitude bookmark (smooth fade to the same target point). */
  goBookmark(id: BookmarkId): void {
    this.camera.goBookmark(id);
    this.hudView.syncAltitude();
  }
  /** Visibility layer toggle (the same LayerController as the settings dialog). */
  setLayer(id: LayerId, on: boolean): void {
    this.o.visibility?.set(id, on);
  }
  /** Height slice above terrain, metres; null turns it off. */
  get sliceM(): number | null {
    return this.view.sliceM;
  }
  setSlice(heightM: number | null): void {
    const next = clampSlice(heightM);
    if (next === this.view.sliceM) return;
    this.view.sliceM = next;
    setViewSlice(this.o.scene, next);
    this.refresh();
  }
  get hiddenCount(): number {
    return this.view.hiddenCount;
  }
  /** H: hides the object under the cursor (or the selection). Session bytes stay untouched. */
  hideUnderCursor(point: Pt | null): boolean {
    const target = (point ? this.selectionModel.pick(point) : null) ?? this.selectionModel.primary;
    if (!target || this.view.isHidden(target)) return false;
    if (this.store.bakedOutline(target) && this.hiddenOutlines().length >= BUILDING_MASK_MAX) {
      this.tools.setNotice(`Можна сховати щонайбільше ${BUILDING_MASK_MAX} будинків.`);
      this.refresh();
      return false;
    }
    if (!this.view.hide(target)) return false;
    this.tools.setNotice(null);
    this.afterHiddenChange();
    return true;
  }
  /** Alt+H: shows every object hidden with H again. */
  showAllHidden(): boolean {
    if (!this.view.showAll()) return false;
    this.tools.setNotice(null);
    this.afterHiddenChange();
    return true;
  }
  private hiddenOutlines(): Quad[] {
    const quads: Quad[] = [];
    for (const target of this.view.hiddenTargets()) {
      const quad = this.store.bakedOutline(target);
      if (quad) quads.push(quad);
    }
    return quads;
  }
  private hiddenTargetExists(target: SelectionTarget): boolean {
    if (target.kind === 'building') return Boolean(this.store.ids[target.index]);
    return Boolean(
      this.store.addedById(target.id) ??
      this.store.fenceById(target.id) ??
      this.store.treeById(target.id),
    );
  }

  private pruneHidden(): void {
    if (this.view.prune(target => this.hiddenTargetExists(target))) this.afterHiddenChange();
  }

  private afterHiddenChange(): void {
    this.selectionModel.retainVisible();
    if (this.hovered >= 0 && this.view.isHidden({ kind: 'building', index: this.hovered }))
      this.setHover(-1);
    const danger = this.tools.danger;
    if (danger && this.view.isHidden(danger)) this.tools.clearDanger();
    const hidden = this.hiddenOutlines();
    setHiddenBuildingMask(this.o.scene, hidden);
    this.overlay.updateBaseOutlines(hidden);
    this.refresh();
  }
  snapPoint(point: Pt): [number, number] {
    return this.snap ? [Math.round(point[0]), Math.round(point[1])] : [point[0], point[1]];
  }

  /**
   * World point under a canvas pixel: what the ray hits first (a roof, the ground), so a click
   * takes the building the pointer is on at any camera tilt; the bare terrain is the fallback.
   * ~10 ms per call: for clicks, not for every pointer move.
   */
  pointAt(clientX: number, clientY: number): [number, number] | null {
    const pick = this.o.scene.pick(
      clientX,
      clientY,
      mesh =>
        mesh.isPickable &&
        mesh.isVisible &&
        mesh.isEnabled() &&
        !mesh.name.startsWith('edit/') &&
        (mesh.layerMask & this.camera.camera.layerMask) !== 0,
    );
    const hit = pick?.pickedPoint;
    if (hit && Number.isFinite(hit.x) && Number.isFinite(hit.z)) return [hit.x, hit.z];
    const ground = this.camera.groundPoint(clientX, clientY);
    return ground ? [ground.x, ground.z] : null;
  }

  /** Highlights the base building under the pointer (nothing when it is the selected one). */
  setHover(index: number): void {
    if (index >= 0 && this.view.isHidden({ kind: 'building', index })) index = -1;
    if (index === this.hovered) return;
    this.hovered = index;
    const quad: Quad | null =
      index < 0 || this.selection?.kind === 'building'
        ? null
        : (this.store.current()[index] ?? null);
    this.overlay.hover(quad, index >= 0 ? this.store.lifts[index] : undefined);
  }

  /** Ground quad the camera sees now and a dot per change, for the minimap. */
  mapState() {
    return this.hudView.mapState();
  }

  /** Marks the proxies and the HUD stale; `update` rebuilds them before the next frame. */
  refresh(): void {
    this.dirty = true;
    // A press right after a drag must see the outline where the drag left it, not one frame ago.
    this.store.invalidateCurrent();
    // A change moves dots on the map.
    this.hudView?.invalidateMap();
  }

  // --- tool, command and file entry points ------------------------------------

  setTool(tool: ToolId): void {
    this.tools.setTool(tool);
  }
  setCategory(id: string): boolean {
    return this.tools.setCategory(id);
  }
  setOption<K extends keyof ToolOptions>(key: K, value: ToolOptions[K]): void {
    this.tools.setOption(key, value);
  }
  startBuilding(point: Pt): void {
    this.tools.startBuilding(point);
  }
  dragBuilding(point: Pt): void {
    this.tools.dragBuilding(point);
  }
  endBuilding(): void {
    this.tools.endBuilding();
  }
  fenceAddPoint(point: Pt): void {
    this.tools.fenceAddPoint(point);
  }
  fenceUndoPoint(): void {
    this.tools.fenceUndoPoint();
  }
  fenceFinish(): void {
    this.tools.fenceFinish();
  }
  fenceCancel(): void {
    this.tools.fenceCancel();
  }
  fencePreview(point: Pt | null): void {
    this.tools.fencePreview(point);
  }
  plantTree(point: Pt): boolean {
    return this.tools.plantTree(point);
  }
  treeRunStart(): void {
    this.tools.treeRunStart();
  }
  cancelDrafts(): void {
    this.tools.cancelDrafts();
  }
  hoverDanger(point: Pt | null): void {
    this.tools.hoverDanger(point);
  }
  bulldoze(point: Pt): boolean {
    return this.tools.bulldoze(point);
  }
  resetTransform(): void {
    this.commands.resetTransform();
  }
  resetSize(): void {
    this.commands.resetSize();
  }
  setBaseSize(index: number, lengthM: number, widthM: number): void {
    this.commands.setBaseSize(index, lengthM, widthM);
  }
  setColour(field: 'wall' | 'roof', name: string | null): void {
    this.commands.setColour(field, name);
  }
  patchAdded(id: string, patch: Partial<Omit<AddedBuilding, 'id'>>): void {
    this.commands.patchAdded(id, patch);
  }
  patchFence(id: string, patch: Partial<Omit<Fence, 'id' | 'pts'>>): void {
    this.commands.patchFence(id, patch);
  }
  patchTree(id: string, patch: Partial<Omit<TreeEdit, 'id' | 'op'>>): void {
    this.commands.patchTree(id, patch);
  }
  nudge(dx: number, dz: number): void {
    this.commands.nudge(dx, dz);
  }
  rotateStep(sign: number): void {
    this.commands.rotateStep(sign);
  }
  rotate(delta: number): void {
    this.commands.rotate(delta);
  }
  removeSelected(): void {
    this.commands.removeSelected();
  }
  toggleSnap(): boolean {
    return this.commands.toggleSnap();
  }
  focusSelected(): void {
    if (this.selection) this.commands.focusSelected();
    else this.hudView.focusPlan(true);
  }
  endRotate(): void {
    this.commands.endRotate();
  }
  requestSave(): void {
    this.files.requestSave();
  }
  cancelSave(): void {
    this.files.cancelSave();
  }
  confirmSave(password: string): SaveResult {
    return this.files.confirmSave(password);
  }
  undo(): void {
    this.files.undo();
  }
  redo(): void {
    this.files.redo();
  }
  importFile(file: File): Promise<void> {
    return this.files.importFile(file);
  }

  // --- frame update and lifecycle ---------------------------------------------

  /** Called once per frame with the held keys; returns nothing. */
  update(dt: number, keys: ReadonlySet<string> = this.keys): void {
    const { scene } = this.o;
    if (scene.activeCamera !== this.camera.camera) scene.activeCamera = this.camera.camera;
    this.zoomBand();
    if (this.dirty) this.redraw();
    this.hudView.updateMap(performance.now());
    const step = Math.min(dt, MAX_STEP_S);
    const axis = (neg: string, pos: string): number =>
      (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0);
    const s = this.selection;
    const live =
      s !== null &&
      !(s.kind === 'building' && this.store.isRemoved(s.index)) &&
      !(s.kind === 'placed' && !this.store.addedById(s.id));
    const placing = this.tool === 'building' && !s;
    const turning = (live || placing) && axis('KeyQ', 'KeyE') !== 0;
    if (turning) {
      const fine = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const delta =
        axis('KeyQ', 'KeyE') * (fine ? FINE_ROTATE_RAD_PER_SECOND : ROTATE_RAD_PER_SECOND) * step;
      if (placing) {
        this.tools.options.yaw += delta;
        if (this.tools.buildingDraft) this.tools.buildingDraft.yaw += delta;
        this.refresh();
      } else this.rotate(delta);
    }
    const cameraTurn = turning ? axis('KeyC', 'KeyZ') : axis('KeyC', 'KeyZ') + axis('KeyE', 'KeyQ');
    this.camera.update(step, {
      panX: axis('KeyA', 'KeyD'),
      panZ: axis('KeyW', 'KeyS'),
      turn: cameraTurn,
    });
    this.analysis.update(step);
    this.hudView.placeLabel();
    this.hudView.syncAltitude();
  }

  private redraw(): void {
    this.dirty = false;
    this.store.invalidateCurrent();
    this.overlay.redraw();
    this.hudView.render();
    if (this.hovered >= 0) {
      const index = this.hovered;
      this.hovered = -1;
      this.setHover(index);
    }
  }

  /** The selection band keeps its screen width whatever the zoom. */
  private zoomBand(): void {
    const scale = Math.max(1, this.camera.radius / 120);
    if (scale === this.bandScale) return;
    this.bandScale = scale;
    this.dirty = true;
  }

  position(): { x: number; z: number } {
    // `target` is (x, ground height, z): the stream follows x and z.
    return this.camera.position();
  }

  dispose(keepCamera = false): void {
    removeEventListener('beforeunload', this.guardUnsaved);
    this.offLayers?.();
    this.onDispose?.();
    this.files.dispose();
    this.analysis.dispose();
    this.overlay.dispose();
    this.hudView.dispose(keepCamera);
    if (!keepCamera) this.camera.dispose();
    this.viewPlugins.dispose(keepCamera);
  }
}
