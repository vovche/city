// Baked outlines, blueprint guides and the shared selection and pointer paint.
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { DriveSurface } from '../drive/drive';
import { type Pt, type Quad } from './geometry';
import type { Road } from './session';
import type { MapFrame } from './minimap';
import { createGuides, overlayTheme } from './edit-theme';
import type { CityViewMode } from '../render/city-view';
import {
  band,
  DANGER,
  DANGER_ALPHA,
  frontArrow,
  GHOST,
  GHOST_ALPHA,
  HOVER,
  HOVER_ALPHA,
  lines,
  PaintLayer,
  SELECTED,
  SELECTED_ALPHA,
  type HeightAt,
} from './paint-layers';

export type { HeightAt } from './paint-layers';

/** Height of the DEM grid in drive.json, bilinear; the same sampling as the free-drive car. */
export function terrainHeight(terrain: DriveSurface['terrain']): HeightAt {
  return (x, z) => {
    const gx = (x - terrain.x0) / terrain.cell;
    const gz = (z - terrain.z0) / terrain.cell;
    const ix = Math.min(Math.max(Math.floor(gx), 0), terrain.n - 1);
    const iz = Math.min(Math.max(Math.floor(gz), 0), terrain.n - 1);
    const fx = Math.min(Math.max(gx - ix, 0), 1);
    const fz = Math.min(Math.max(gz - iz, 0), 1);
    const row0 = terrain.heights[iz]!;
    const row1 = terrain.heights[iz + 1] ?? row0;
    const g00 = row0[ix]!;
    const g10 = row0[ix + 1] ?? g00;
    const g01 = row1[ix] ?? g00;
    const g11 = row1[ix + 1] ?? g10;
    return (g00 * (1 - fx) + g10 * fx) * (1 - fz) + (g01 * (1 - fx) + g11 * fx) * fz;
  };
}

export interface EditLayers {
  /** Re-themes outlines, roads and blueprint guides for the active editor view. */
  setTheme(mode: CityViewMode): void;
  /** Blueprint guides: city frame + optional whole-region frame, null when not blueprint. */
  setGuides(guides: { city: MapFrame; region: MapFrame | null } | null): void;
  setBuildings(quads: readonly Quad[]): void;
  setRoads(roads: readonly Road[]): void;
  /** Light fill of the building under the pointer; null hides it. */
  hover(quad: Quad | null, lift?: number): void;
  /** Selection of the building: fill, a wide border band and an arrow on its front edge. */
  select(quad: Quad | null, scale?: number, lift?: number): void;
  danger(polys: readonly (readonly Pt[])[], lift?: number): void;
  ghost(polys: readonly (readonly Pt[])[], lift?: number): void;
  dispose(): void;
}

export function createEditLayers(scene: Scene, heightAt: HeightAt): EditLayers {
  const cache = new Map<string, StandardMaterial>();
  let buildings: LinesMesh | null = null;
  let roads: LinesMesh | null = null;
  let selection: LinesMesh | null = null;
  const hoverPaint = new PaintLayer(scene, 'edit/hover', HOVER, HOVER_ALPHA, heightAt, cache);
  const selectPaint = new PaintLayer(
    scene,
    'edit/selected',
    SELECTED,
    SELECTED_ALPHA,
    heightAt,
    cache,
  );
  const bandPaint = new PaintLayer(scene, 'edit/selected-band', SELECTED, 0.95, heightAt, cache);
  const ghostPaint = new PaintLayer(scene, 'edit/ghost', GHOST, GHOST_ALPHA, heightAt, cache);
  const dangerPaint = new PaintLayer(scene, 'edit/danger', DANGER, DANGER_ALPHA, heightAt, cache);
  let theme: CityViewMode = 'reality';
  let guides: LinesMesh[] = [];
  // Blueprint ink is not hazed by the scene fog, so the drawing reads from the map altitude.
  const crisp = (mesh: LinesMesh): LinesMesh => {
    mesh.applyFog = theme !== 'blueprint';
    return mesh;
  };
  const applyTheme = (): void => {
    const ink = overlayTheme(theme);
    if (buildings) {
      buildings.color = ink.outline.colour;
      buildings.alpha = ink.outline.alpha;
    }
    if (roads) {
      roads.color = ink.road.colour;
      roads.alpha = ink.road.alpha;
    }
    for (const guide of guides) guide.setEnabled(theme === 'blueprint');
    for (const mesh of [buildings, roads, selection, ...guides]) if (mesh) crisp(mesh);
  };
  const closed = (quad: Quad): Pt[] => [...quad, quad[0]!];
  const layers: EditLayers = {
    setTheme(mode) {
      theme = mode;
      applyTheme();
    },
    setGuides(frame) {
      if (frame && guides.length === 0) guides = createGuides(scene, frame, heightAt);
      applyTheme();
    },
    setBuildings(quads) {
      buildings?.dispose();
      buildings = lines(scene, 'edit/buildings', quads.map(closed), heightAt);
      applyTheme();
    },
    setRoads(list) {
      roads?.dispose();
      roads = lines(
        scene,
        'edit/roads',
        list.map(r => r.pts),
        heightAt,
      );
      applyTheme();
    },
    hover(quad, lift) {
      hoverPaint.set(quad ? [quad] : [], lift ?? 0);
    },
    select(quad, scale = 1, lift = 0) {
      selection?.dispose();
      selection = null;
      if (!quad) {
        selectPaint.set([]);
        bandPaint.set([]);
        return;
      }
      selection = crisp(lines(scene, 'edit/selected', [closed(quad)], heightAt));
      selection.color = SELECTED;
      // On the roof: paint on the ground is hidden by the building itself.
      selectPaint.set([quad], lift);
      bandPaint.set([...band(quad, scale), frontArrow(quad, scale)], lift);
    },
    ghost(polys, lift = 0) {
      ghostPaint.set(polys, lift);
    },
    danger(polys, lift = 0) {
      dangerPaint.set(polys, lift);
    },
    dispose() {
      for (const mesh of [buildings, roads, selection, ...guides]) {
        mesh?.dispose();
      }
      for (const layer of [hoverPaint, selectPaint, bandPaint, ghostPaint, dangerPaint])
        layer.dispose();
      for (const material of cache.values()) material.dispose();
      cache.clear();
    },
  };
  return layers;
}
