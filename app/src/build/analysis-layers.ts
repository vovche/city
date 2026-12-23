// View-only layers, separate from both the exported session and the runtime material switches.
import type { Scene } from '@babylonjs/core/scene';
import type { CityViewMode } from '../render/city-view';
import { BudgetOverlay } from './budget-overlay';
import { BudgetPreview } from './budget-preview';
import type { CameraController } from './camera-controller';
import { AnalysisPanel, type AnalysisId } from './hud-analysis';
import { UNPLACED_KINDS } from './issue-markers-style';
import { IssueMarkers } from './issue-markers';
import type { Issue } from './issues';
import type { Street } from './road-source';
import type { SessionStore } from './session-store';
import type { LoadedPackage, TileBudgetHeatmap } from './tile-budget';
import { TrafficPreviewLayer } from './traffic-preview-render';

const TILE_ALTITUDE_M = 1200;
const ISSUE_ALTITUDE_M = 120;

export class AnalysisLayers {
  readonly budget: BudgetPreview;
  readonly heat: BudgetOverlay;
  readonly markers: IssueMarkers;
  private traffic?: TrafficPreviewLayer;
  private hud?: AnalysisPanel;
  private lastHeat?: TileBudgetHeatmap;
  private lastRoads?: readonly Street[];
  private lastIssues?: readonly Issue[];
  private count = -1;
  private disposed = false;
  constructor(
    private scene: Scene,
    private store: SessionStore,
    private camera: CameraController,
    loaded?: LoadedPackage,
    host?: HTMLElement,
  ) {
    this.budget = new BudgetPreview(store, loaded);
    this.heat = new BudgetOverlay(scene, store.heightAt);
    this.markers = new IssueMarkers(scene, store.heightAt);
    if (host) {
      this.hud = new AnalysisPanel(host, {
        toggle: (id, on) => this.setEnabled(id, on),
        locate: cell => camera.focus(...cell.centre, TILE_ALTITUDE_M),
      });
      this.heat.onHover = cell => this.hud?.card.setCell(cell);
    }
  }

  setPalette(mode: CityViewMode): void {
    this.heat.setPalette(mode);
    this.hud?.card.setPalette(mode);
  }

  setEnabled(id: AnalysisId, on: boolean): void {
    if (this.disposed) return;
    if (id === 'budget') {
      if (on) this.syncBudget();
      this.heat.setEnabled(on);
      if (on) this.aim();
    } else if (id === 'traffic') {
      if (on) this.traffic ??= new TrafficPreviewLayer(this.scene, this.store.heightAt);
      this.traffic?.setEnabled(on);
      if (on) this.syncTraffic(0);
    } else if (id === 'issues') {
      this.markers.setEnabled(on);
      if (on) this.syncMarkers();
    } else return;
    this.hud?.setEnabled(id, on);
  }

  private syncBudget(): void {
    const heat = this.budget.current();
    if (this.lastHeat === heat) return;
    this.lastHeat = heat;
    this.hud?.setData(heat);
    this.heat.setData(heat);
  }
  private aim(): void {
    const { x, z } = this.camera.rts.target;
    this.heat.hover(x, z);
  }

  private syncMarkers(): void {
    const issues = this.store.plan.diagnostics.issues;
    if (issues === this.lastIssues) return;
    this.lastIssues = issues;
    this.markers.setIssues(issues);
    this.hud?.setIssues(issues.length, this.markers.stats.markers);
  }

  private syncTraffic(dt: number): void {
    const cars = this.traffic;
    if (!cars?.enabled) return;
    const { store, camera } = this;
    if (store.roads !== this.lastRoads) {
      this.lastRoads = store.roads;
      cars.setNetwork(store.roads, {
        graph: store.graph,
        changed: store.diff.changed.roads?.map(r => r.id) ?? [],
      });
    }
    const { x, z } = camera.rts.target;
    cars.update(dt, { x, z, radius: camera.radius });
    if (this.count === cars.sim.activeCount) return;
    this.count = cars.sim.activeCount;
    this.hud?.setTraffic(this.count);
  }

  get activeCars(): number {
    return this.traffic?.enabled ? this.traffic.sim.activeCount : 0;
  }

  focusIssue(issue: Issue): void {
    if (!UNPLACED_KINDS.has(issue.kind)) this.camera.focus(...issue.at, ISSUE_ALTITUDE_M);
  }

  update(dt: number): void {
    if (this.disposed) return;
    if (this.heat.enabled) {
      this.syncBudget();
      this.aim();
    }
    if (this.markers.isEnabled) this.syncMarkers();
    if (this.traffic?.enabled) this.syncTraffic(dt);
  }

  dispose(): void {
    this.disposed = true;
    this.traffic?.dispose();
    this.heat.dispose();
    this.markers.dispose();
    this.hud?.dispose();
    this.hud = undefined;
  }
}
