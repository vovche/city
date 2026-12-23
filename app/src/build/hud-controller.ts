// HUD half of the city editor: turns the store, selection, tools and conflicts into the model
// the DOM HUD draws, draws the minimap state and places the floating id label of the selection.
import type { Scene } from '@babylonjs/core/scene';
import type { LayerState } from '../render/layers';
import type { CameraController } from './camera-controller';
import type { EditHud, EditHudModel, EditMapState } from './hud-types';
import { projectPoint, type Selection as SelectionTarget } from './editor-types';
import { quadSize, type Pt } from './geometry';
import type { OverlayRenderer } from './overlay-renderer';
import type { Selection } from './selection';
import type { SessionStore } from './session-store';
import type { ToolManager } from './tool-manager';
import type { ViewState } from './view-state';
import { isEmptySession } from './review';
import { changePoints, planFrame, planMarks } from './plan-focus';
import { cityViewMode } from '../render/city-view';

export interface HudDeps {
  hud: EditHud;
  canvas: HTMLCanvasElement;
  scene: Scene;
  store: SessionStore;
  selection: Selection;
  tools: ToolManager;
  camera: CameraController;
  overlay: OverlayRenderer;
  view: ViewState;
  visible(): Readonly<LayerState>;
  saveReview(): readonly string[] | null;
}

export class HudController {
  private mapAt = 0;
  private mapKey = '';
  private altitudeText = '';

  constructor(private readonly d: HudDeps) {}

  render(): void {
    const { store, selection, tools, overlay } = this.d;
    this.d.hud.render({
      problem: null,
      plan: tools.planPanel,
      issues: store.plan.diagnostics.issues,
      hasBlueprint: !isEmptySession(store.diff.changed) || !isEmptySession(store.diff.removed),
      drafting: tools.drafting || store.session.inChange,
      tool: tools.tool,
      demolition: tools.bulldozer.plan?.label,
      category: tools.category,
      stats: store.stats(),
      options: tools.options,
      selection: this.selectionModel(),
      counts: {
        buildings: store.session.value.buildings.length,
        added: store.added.length,
        fences: store.fences.length,
        trees: store.trees.length,
      },
      conflicts: [...overlay.conflicts.keys()],
      groupSize: selection.groupSize,
      canUndo: store.session.canUndo,
      canRedo: store.session.canRedo,
      notice: tools.notice,
      hint: tools.hint,
      unsaved: store.unsaved,
      saveReview: this.d.saveReview(),
      altitudeM: this.d.camera.altitude,
      layers: { ...this.d.visible() },
      hiddenCount: this.d.view.hiddenCount,
      sliceM: this.d.view.sliceM,
      viewMode: cityViewMode(this.d.scene),
    });
    this.syncAltitude();
  }

  focusPlan(preferSelection: boolean): void {
    const { store, tools, camera, canvas, view } = this.d;
    if (tools.drafting || store.session.inChange) return;
    const rect = canvas.getBoundingClientRect();
    const selected =
      preferSelection && tools.tool === 'road'
        ? tools.road.targets(tools).flatMap(r => r.pts)
        : preferSelection && tools.tool === 'zone'
          ? tools.zone.selected?.poly
          : undefined;
    const pts = selected?.length ? selected : changePoints(store, this.d.visible(), view);
    const target = planFrame(pts, camera.rts.alpha, camera.camera.fov, rect.width, rect.height);
    if (target) {
      camera.focus(target.x, target.z, target.altitude);
      if (!preferSelection && tools.notice) {
        tools.setNotice(null);
        tools.refresh();
      }
    } else if (!preferSelection) {
      tools.setNotice('Для перегляду змін увімкніть їхні шари або покажіть приховані об’єкти.');
      tools.refresh();
    }
  }

  /** Keeps the altitude badge live during a bookmark fade or wheel zoom, without a full redraw. */
  syncAltitude(): void {
    const text = `↕ ${Math.round(this.d.camera.altitude)} м`;
    if (text === this.altitudeText) return;
    this.altitudeText = text;
    this.d.hud.setAltitude?.(text);
  }

  /** What the property panel shows for the selection. */
  private selectionModel(): EditHudModel['selection'] {
    const { store, selection } = this.d;
    const s = selection.primary;
    const e = store.editOfSelection(s);
    const view = this.d.view;
    if (!s || !e || view.isHidden(s)) return null;
    if (s.kind === 'building') {
      const size = quadSize(store.base[s.index]!);
      return {
        address: store.addressOf(s.index),
        ...e,
        kind: 'building',
        baseLength: size.length,
        baseWidth: size.width,
        wall: store.editOf(s.index).wall ?? null,
        roof: store.editOf(s.index).roof ?? null,
        length: e.length ?? 1,
        width: e.width ?? 1,
        added: null,
        fence: null,
        tree: null,
      };
    }
    return {
      address: null,
      ...e,
      kind: 'placed',
      baseLength: null,
      baseWidth: null,
      wall: null,
      roof: null,
      length: 1,
      width: 1,
      added: store.addedById(s.id) ?? null,
      fence: store.fenceById(s.id) ?? null,
      tree: store.treeById(s.id) ?? null,
    };
  }

  /** Ground quad the camera sees now (canvas corners) and a dot per change, for the minimap. */
  mapState(): EditMapState {
    const { store, camera, view } = this.d;
    const rts = camera.rts;
    const canvas = this.d.canvas.getBoundingClientRect();
    const seen: Pt[] = [];
    for (const [fx, fy] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      const hit = rts.groundPoint(canvas.left + canvas.width * fx, canvas.top + canvas.height * fy);
      if (hit) seen.push([hit.x, hit.z]);
    }
    const dots = planMarks(store, this.d.visible(), view).map(({ at: [x, z], hex }) => ({
      x,
      z,
      hex,
    }));
    return { frame: store.mapFrame, view: seen, dots };
  }

  /** Follows the camera without redrawing the minimap every frame. */
  updateMap(now: number): void {
    const rts = this.d.camera.rts;
    const key = `${Math.round(rts.target.x)}:${Math.round(rts.target.z)}:${Math.round(rts.radius)}:${Math.round(rts.alpha * 20)}:${Math.round(rts.beta * 40)}`;
    if (key !== this.mapKey && now - this.mapAt > 120) {
      this.mapKey = key;
      this.mapAt = now;
      this.d.hud.drawMap(this.mapState());
    }
  }

  /** A change moves dots on the map; the next frame redraws it. */
  invalidateMap(): void {
    this.mapKey = '';
  }

  placeLabel(): void {
    const { store, selection, camera, overlay } = this.d;
    const s = selection.primary;
    if (!s || this.d.view.isHidden(s)) return this.d.hud.hideLabel();
    const [lx, lz] = selection.selectionCentre();
    const lift = s.kind === 'building' ? store.lifts[s.index]! : 3;
    const p = projectPoint(this.d.scene, camera.rts, lx, store.heightAt(lx, lz) + lift, lz);
    if (!p) return this.d.hud.hideLabel();
    const id = this.idOf(s);
    const mark = overlay.conflicts.has(id) ? ' · на дорозі' : '';
    const address = s.kind === 'building' ? store.addressOf(s.index) : null;
    const dim =
      cityViewMode(this.d.scene) === 'blueprint' ? selectionDimensions(this.d.store, s) : '';
    const size = dim ? ` · ${dim}` : '';
    this.d.hud.showLabel(`${address ?? id}${mark}${size}`, p.x, p.y);
  }

  private idOf(s: SelectionTarget): string {
    return s.kind === 'building' ? this.d.store.ids[s.index]! : s.id;
  }

  dispose(keepView = false): void {
    this.d.hud.dispose(keepView);
  }
}

/** Blueprint size annotation: current footprint sides or fence length in whole metres. */
export function selectionDimensions(store: SessionStore, selection: SelectionTarget): string {
  if (selection.kind === 'building') {
    const quad = store.current()[selection.index];
    if (!quad) return '';
    const size = quadSize(quad);
    return `${Math.round(size.length)}×${Math.round(size.width)} м`;
  }
  const added = store.addedById(selection.id);
  if (added) return `${Math.round(added.length)}×${Math.round(added.width)} м`;
  const fence = store.fenceById(selection.id);
  if (fence) {
    let length = 0;
    for (let i = 0; i + 1 < fence.pts.length; i++) {
      const a = fence.pts[i]!;
      const b = fence.pts[i + 1]!;
      length += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    return `${Math.round(length)} м`;
  }
  return '';
}
