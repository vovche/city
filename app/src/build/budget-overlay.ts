// Babylon half of the B4 «Бюджет» layer: the ready tileBudgetHeatmap as ONE vertex-coloured
// mesh (translucent fills, hatched `over` tiles, level ring, dark edge, hover ring), the same
// unlit always-on-top ink as the blueprint overlays but drawn under every plan layer.
// A hidden layer only stores its inputs: no geometry, no colours, no uploads until shown.
// A new heat map over the same grid rewrites colours only; the aimed tile moves one ring.
//
// Usage (editor wiring):
//   const layer = new BudgetOverlay(scene, store.heightAt, { palette: view.mode });
//   const card = new BudgetOverlayWidget(panelBody, { palette: view.mode });
//   layer.onHover = cell => card.setCell(cell);
//   const heat = tileBudgetHeatmap(index, check, sessionDelta); // on session change
//   layer.setData(heat);
//   card.setData(heat);
//   layer.enabled = layers.budget; // per frame or on toggle:
//   layer.hover(camera.target.x, camera.target.z);
//   layer.setPalette(mode);
//   card.setPalette(mode); // on city view change
//   layer.dispose();
//   card.dispose();
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { CityViewMode } from '../render/city-view';
import { DEFAULT_CITY_VIEW_MODE } from '../render/city-view';
import { inkMaterial } from './blueprint';
import {
  FILL_VERTS,
  HATCH_VERTS,
  heatIndices,
  heatLayout,
  hideRing,
  RING_VERTS,
  writeColour,
  writeHeatPositions,
  writeHover,
  type HeatLayout,
} from './budget-overlay-geometry';
import { budgetPalette, fillAlpha, hexRgb, type BudgetPalette } from './budget-overlay-palette';
import { RENDER_GROUP, type HeightAt } from './paint-layers';
import type { BudgetLevel, TileBudgetCell, TileBudgetHeatmap } from './tile-budget';

export const BUDGET_MESH_NAME = 'edit/budget-heat';
/** Below plan land (−11) and every other plan layer: the plan always stays on top. */
export const BUDGET_ALPHA_INDEX = -12;
/** Extra fill alpha of the aimed tile. */
const HOVER_FILL_BOOST = 0.12;
const HOVER_CASING_ALPHA = 0.95;

export interface BudgetOverlayOptions {
  palette?: CityViewMode;
}

export class BudgetOverlay {
  /** Called when the aimed tile changes (also to null), only while the layer is shown. */
  onHover?: (cell: TileBudgetCell | null) => void;

  private on = false;
  private heat: TileBudgetHeatmap | null = null;
  private dirty = false;
  private mode: CityViewMode;
  private palette: BudgetPalette;

  private cells: readonly TileBudgetCell[] = [];
  private bounds = new Float64Array(0);
  private layout?: HeatLayout;
  private mesh?: Mesh;
  private positions?: Float32Array;
  private colours?: Float32Array;

  /** Tile lookup: grid of cell indices (−1 = no tile). */
  private grid = new Int32Array(0);
  private gridX = 0;
  private gridZ = 0;
  private gridSize = 1;
  private gridCols = 0;
  private gridRows = 0;

  private rebuild = false;
  private rgb: PaletteRgb;
  private aimX = Number.NaN;
  private aimZ = Number.NaN;
  private hovered = -1;

  constructor(
    private readonly scene: Scene,
    private readonly heightAt: HeightAt,
    options: BudgetOverlayOptions = {},
  ) {
    this.mode = options.palette ?? DEFAULT_CITY_VIEW_MODE;
    this.palette = budgetPalette(this.mode);
    this.rgb = paletteRgb(this.palette);
  }

  get enabled(): boolean {
    return this.on;
  }

  set enabled(on: boolean) {
    this.setEnabled(on);
  }

  setEnabled(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (on) this.sync();
    else this.mesh?.setEnabled(false);
  }

  /** The aimed tile, or null (none, outside the grid, hidden layer or stale data). */
  get hoveredCell(): TileBudgetCell | null {
    return this.on && this.hovered >= 0 ? this.cells[this.hovered]! : null;
  }

  /** Stores the heat map; it is drawn when (and only while) the layer is shown. */
  setData(heat: TileBudgetHeatmap | null): void {
    if (heat === this.heat) return;
    this.heat = heat;
    this.dirty = true;
    if (this.on) this.sync();
  }

  setPalette(mode: CityViewMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.palette = budgetPalette(mode);
    this.rgb = paletteRgb(this.palette);
    if (this.on && this.mesh?.isEnabled()) this.paint();
  }

  /** Aims at world (x, z), e.g. the camera target each frame; cheap when the tile is unchanged. */
  hover(x: number, z: number): TileBudgetCell | null {
    this.aimX = x;
    this.aimZ = z;
    if (!this.on || this.dirty) return null;
    this.aim(this.lookup(x, z));
    return this.hoveredCell;
  }

  clearHover(): void {
    this.aimX = this.aimZ = Number.NaN;
    if (this.on && !this.dirty) this.aim(-1);
  }

  /** Cell under a world point in the current data (works while hidden; no drawing). */
  cellAt(x: number, z: number): TileBudgetCell | null {
    if (this.dirty) this.adopt();
    const i = this.lookup(x, z);
    return i >= 0 ? this.cells[i]! : null;
  }

  dispose(): void {
    this.mesh?.dispose(false, true);
    this.mesh = this.positions = this.colours = this.layout = undefined;
    this.heat = null;
    this.cells = [];
    this.hovered = -1;
    this.onHover = undefined;
  }

  /** Show or new data: adopt it, (re)build when the grid changed, re-aim and repaint. */
  private sync(): void {
    const before = this.hovered;
    if (this.dirty && this.adopt()) this.mesh?.setEnabled(false);
    if (!this.cells.length) {
      this.mesh?.setEnabled(false);
      this.hovered = -1;
      if (before >= 0) this.onHover?.(null);
      return;
    }
    if (!this.mesh || this.layout?.tiles !== this.cells.length || this.rebuild) this.build();
    this.hovered = this.lookup(this.aimX, this.aimZ);
    this.placeHover();
    this.paint();
    this.mesh!.setEnabled(true);
    this.onHover?.(this.hoveredCell);
  }

  /** Takes the cells of the stored heat map; true when the tile geometry changed. */
  private adopt(): boolean {
    this.dirty = false;
    const cells = this.heat?.ok ? this.heat.tiles : [];
    this.cells = cells;
    let changed = cells.length * 4 !== this.bounds.length;
    if (changed) this.bounds = new Float64Array(cells.length * 4);
    for (let t = 0; t < cells.length; t++)
      for (let k = 0; k < 4; k++) {
        const v = cells[t]!.bounds[k]!;
        if (this.bounds[t * 4 + k] !== v) {
          this.bounds[t * 4 + k] = v;
          changed = true;
        }
      }
    if (changed) {
      this.index();
      this.rebuild = true;
    }
    return changed;
  }

  private index(): void {
    const cells = this.cells;
    if (!cells.length) {
      this.grid = new Int32Array(0);
      this.gridCols = this.gridRows = 0;
      return;
    }
    const first = cells[0]!;
    const size = first.bounds[2] - first.bounds[0];
    let minCol = Infinity,
      minRow = Infinity,
      maxCol = -Infinity,
      maxRow = -Infinity;
    for (const c of cells) {
      minCol = Math.min(minCol, c.col);
      minRow = Math.min(minRow, c.row);
      maxCol = Math.max(maxCol, c.col);
      maxRow = Math.max(maxRow, c.row);
    }
    this.gridSize = size;
    this.gridX = first.bounds[0] - (first.col - minCol) * size;
    this.gridZ = first.bounds[1] - (first.row - minRow) * size;
    this.gridCols = maxCol - minCol + 1;
    this.gridRows = maxRow - minRow + 1;
    this.grid = new Int32Array(this.gridCols * this.gridRows).fill(-1);
    cells.forEach((c, i) => {
      this.grid[(c.row - minRow) * this.gridCols + (c.col - minCol)] = i;
    });
  }

  private lookup(x: number, z: number): number {
    if (!(this.gridSize > 0) || !Number.isFinite(x) || !Number.isFinite(z)) return -1;
    const col = Math.floor((x - this.gridX) / this.gridSize);
    const row = Math.floor((z - this.gridZ) / this.gridSize);
    if (col < 0 || row < 0 || col >= this.gridCols || row >= this.gridRows) return -1;
    return this.grid[row * this.gridCols + col]!;
  }

  private build(): void {
    const layout = heatLayout(this.cells.length);
    this.layout = layout;
    this.positions = new Float32Array(layout.vertices * 3);
    this.colours = new Float32Array(layout.vertices * 4);
    this.rebuild = false;
    writeHeatPositions(this.positions, layout, this.bounds, this.heightAt);
    let mesh = this.mesh;
    if (!mesh) {
      mesh = new Mesh(BUDGET_MESH_NAME, this.scene);
      mesh.isPickable = false;
      mesh.applyFog = false;
      mesh.hasVertexAlpha = true;
      mesh.renderingGroupId = RENDER_GROUP;
      mesh.alphaIndex = BUDGET_ALPHA_INDEX;
      mesh.material = inkMaterial(this.scene, BUDGET_MESH_NAME);
      this.mesh = mesh;
    }
    const data = new VertexData();
    data.positions = this.positions;
    data.colors = this.colours;
    data.indices = heatIndices(layout);
    data.applyToMesh(mesh, true);
  }

  private aim(next: number): void {
    if (next === this.hovered) return;
    const previous = this.hovered;
    this.hovered = next;
    if (this.mesh?.isEnabled()) {
      this.placeHover();
      if (previous >= 0) this.paintFill(previous);
      if (next >= 0) this.paintFill(next);
      this.mesh.updateVerticesData(VertexBuffer.ColorKind, this.colours!, false);
    }
    this.onHover?.(this.hoveredCell);
  }

  private placeHover(): void {
    const positions = this.positions!,
      layout = this.layout!;
    if (this.hovered >= 0) writeHover(positions, layout, this.bounds, this.hovered, this.heightAt);
    else {
      hideRing(positions, layout.hoverCasing);
      hideRing(positions, layout.hover);
    }
    this.mesh!.updateVerticesData(VertexBuffer.PositionKind, positions, false);
  }

  private paintFill(t: number): void {
    const { level, worst } = this.cells[t]!.usage;
    const boost = t === this.hovered ? HOVER_FILL_BOOST : 0;
    const alpha = fillAlpha(this.palette, level, worst) + boost;
    const at = this.layout!.fill + t * FILL_VERTS;
    writeColour(this.colours!, at, FILL_VERTS, this.rgb[level], alpha);
  }

  private paint(): void {
    const layout = this.layout!,
      colours = this.colours!,
      p = this.palette,
      rgb = this.rgb;
    for (let t = 0; t < this.cells.length; t++) {
      const level = this.cells[t]!.usage.level;
      this.paintFill(t);
      const hatchAlpha = level === 'over' ? p.hatchAlpha : 0;
      writeColour(colours, layout.hatch + t * HATCH_VERTS, HATCH_VERTS, rgb.hatch, hatchAlpha);
      writeColour(colours, layout.ring + t * RING_VERTS, RING_VERTS, rgb[level], p.ringAlpha);
      writeColour(colours, layout.edge + t * RING_VERTS, RING_VERTS, rgb.edge, p.edgeAlpha);
    }
    writeColour(colours, layout.hoverCasing, RING_VERTS, rgb.hoverCasing, HOVER_CASING_ALPHA);
    writeColour(colours, layout.hover, RING_VERTS, rgb.hover, 1);
    this.mesh!.updateVerticesData(VertexBuffer.ColorKind, colours, false);
  }
}

type PaletteRgb = Record<BudgetLevel | 'edge' | 'hatch' | 'hover' | 'hoverCasing', number[]>;

function paletteRgb(p: BudgetPalette): PaletteRgb {
  return {
    ok: hexRgb(p.level.ok),
    near: hexRgb(p.level.near),
    over: hexRgb(p.level.over),
    edge: hexRgb(p.edge),
    hatch: hexRgb(p.hatch),
    hover: hexRgb(p.hover),
    hoverCasing: hexRgb(p.hoverCasing),
  };
}
