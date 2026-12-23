// Overlay half of the city editor: proxy contours of edited buildings, placed objects, the
// selection and bulldozer paint, and the road conflicts found while rebuilding them.
import type { Scene } from '@babylonjs/core/scene';
import type { CameraController } from './camera-controller';
import { createEditLayers, type EditLayers } from './edit-layers';
import { disc, quadCentre, strip, type Pt, type Quad } from './geometry';
import { treeSwatch } from './palette';
import { ObjectOverlay } from './object-overlay';
import { PlanOverlay } from './plan-overlay';
import type { Selection } from './selection';
import type { SessionStore } from './session-store';
import type { ToolManager } from './tool-manager';
import type { ViewState } from './view-state';
import type { CityViewMode } from '../render/city-view';

export interface OverlayDeps {
  scene: Scene;
  store: SessionStore;
  selection: Selection;
  tools: ToolManager;
  camera: CameraController;
  view: ViewState;
}

export class OverlayRenderer {
  get conflicts() {
    return this.d.store.plan.diagnostics.conflicts;
  }
  private readonly objects: ObjectOverlay;
  private readonly plan: PlanOverlay;
  private readonly layers: EditLayers;
  private readonly d: OverlayDeps;

  constructor(deps: OverlayDeps) {
    this.d = deps;
    const { store, scene } = deps;
    this.layers = createEditLayers(scene, store.heightAt);
    this.objects = new ObjectOverlay(deps);
    this.plan = new PlanOverlay(deps);
    this.layers.setRoads(store.packageRoads);
    this.layers.setBuildings(store.baked);
  }

  /** Light fill of the building under the pointer; null hides it. */
  hover(quad: Quad | null, lift?: number): void {
    this.layers.hover(quad, lift);
  }

  /** Re-themes editor overlays and toggles the blueprint grid/frame guides. */
  setViewMode(mode: CityViewMode): void {
    const { store } = this.d;
    this.layers.setTheme(mode);
    this.layers.setGuides(
      mode === 'blueprint' ? { city: store.mapFrame, region: store.regionFrame } : null,
    );
  }

  /** Rebuilds the base outline lines without the buildings hidden by H / Alt+H. */
  updateBaseOutlines(hidden: readonly Quad[]): void {
    const mask = new Set(hidden);
    this.layers.setBuildings(this.d.store.baked.filter(quad => !mask.has(quad)));
  }

  redraw(): void {
    const { camera } = this.d;
    this.objects.redraw();
    this.plan.redraw();
    // Selection paint: a base building on its roof, a placed object just above its proxy.
    const scale = Math.max(1, camera.radius / 120);
    this.paintSelection(scale);
    this.paintDanger(scale);
  }

  /** Red paint on what the bulldozer is about to remove. */
  private paintDanger(scale: number): void {
    const { store, tools, view } = this.d;
    const raw = tools.tool === 'bulldozer' ? tools.danger : null;
    const s = raw && !view.isHidden(raw) ? raw : null;
    const polys: Pt[][] = [];
    let lift = 0;
    if (s?.kind === 'building') {
      const quad = store.current()[s.index];
      if (quad) polys.push([...quad]);
      lift = store.lifts[s.index] ?? 0;
    } else if (s) {
      const a = store.addedById(s.id);
      const f = store.fenceById(s.id);
      const t = store.treeById(s.id);
      if (a) {
        polys.push([...store.addedQuad(a)]);
        lift = 0.05;
      } else if (f) polys.push(...strip(f.pts, 1.4 * scale));
      else if (t) polys.push(disc(t.x, t.z, (treeSwatch(t.kind)?.radius ?? 1.5) + 0.5 * scale));
    }
    this.layers.danger(polys, lift);
  }

  private paintSelection(scale: number): void {
    const { store, selection, view } = this.d;
    const s = selection.primary && !view.isHidden(selection.primary) ? selection.primary : null;
    const ghost: Pt[][] = [];
    let quad: Quad | null = null;
    let lift = 0;
    if (s?.kind === 'building') {
      quad = store.current()[s.index] ?? null;
      lift = store.lifts[s.index] ?? 0;
    } else if (s) {
      const a = store.addedById(s.id);
      if (a) {
        quad = store.addedQuad(a);
        lift = 0.05;
      } else {
        const f = store.fenceById(s.id);
        if (f) ghost.push(...strip(f.pts, 1.4 * scale));
        else {
          const t = store.treeById(s.id);
          if (t) ghost.push(disc(t.x, t.z, (treeSwatch(t.kind)?.radius ?? 1.5) + 0.5 * scale));
        }
      }
    }
    // The group: a lighter mark on each member; the box being dragged out.
    for (const g of selection.group) {
      if (view.isHidden(g)) continue;
      if (g.kind === 'building')
        ghost.push(
          disc(
            ...quadCentre(
              store.current()[g.index] ?? [
                [0, 0],
                [0, 0],
                [0, 0],
                [0, 0],
              ],
            ),
            1.6 * scale,
          ),
        );
      else {
        const a = store.addedById(g.id);
        if (a) ghost.push([...store.addedQuad(a)]);
        else {
          const t = store.treeById(g.id);
          if (t) ghost.push(disc(t.x, t.z, 2 * scale));
        }
      }
    }
    const box = selection.boxPreview;
    if (box && box.length === 4) ghost.push(box);
    this.layers.select(quad, scale, lift);
    this.layers.ghost(ghost, lift + 0.02);
  }

  dispose(): void {
    this.objects.dispose();
    this.plan.dispose();
    this.layers.dispose();
  }
}
