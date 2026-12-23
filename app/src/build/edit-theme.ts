// Look of the editor overlays per city view (city-view.ts): outline and road ink, and the blueprint
// guides (1 km grid, city and region frames). Geometry of the other overlays is in edit-layers.ts.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { CityViewMode } from '../render/city-view';
import type { Pt } from './geometry';
import type { MapFrame } from './minimap';
import { lines, OUTLINE, ROAD, type HeightAt } from './paint-layers';

export interface OverlayInk {
  colour: Color3;
  alpha: number;
}

export interface OverlayTheme {
  /** footprint outlines (and the outlines of added buildings) */
  outline: OverlayInk;
  road: OverlayInk;
}

const THEMES: Readonly<Record<CityViewMode, OverlayTheme>> = {
  reality: {
    outline: { colour: OUTLINE, alpha: 0.6 },
    road: { colour: ROAD, alpha: 0.9 },
  },
  urban: {
    outline: { colour: new Color3(0.95, 0.97, 0.92), alpha: 0.5 },
    road: { colour: new Color3(1, 0.78, 0.36), alpha: 0.62 },
  },
  blueprint: {
    outline: { colour: new Color3(0.08, 0.2, 0.34), alpha: 0.9 },
    road: { colour: new Color3(0.08, 0.3, 0.52), alpha: 0.9 },
  },
};

export function overlayTheme(mode: CityViewMode): OverlayTheme {
  return THEMES[mode];
}

/** Blueprint guides; their visibility follows the view (`setTheme`). */
export interface GuideInks {
  grid: OverlayInk;
  city: OverlayInk;
  region: OverlayInk;
}
export const GUIDE_INKS: GuideInks = {
  grid: { colour: new Color3(0.36, 0.53, 0.72), alpha: 0.32 },
  city: { colour: new Color3(0.08, 0.26, 0.46), alpha: 0.85 },
  region: { colour: new Color3(0.42, 0.55, 0.68), alpha: 0.72 },
};
/** Grid step of the blueprint guides, m. */
export const GUIDE_GRID_STEP_M = 1000;

function inked(mesh: LinesMesh, ink: OverlayInk): LinesMesh {
  mesh.color = ink.colour;
  mesh.alpha = ink.alpha;
  return mesh;
}

function frameRect(f: MapFrame): Pt[] {
  return [
    [f.x0, f.z0],
    [f.x0 + f.size, f.z0],
    [f.x0 + f.size, f.z0 + f.size],
    [f.x0, f.z0 + f.size],
    [f.x0, f.z0],
  ];
}

/** 1 km grid over the city frame, the city frame and (when known) the whole-region frame. */
export function createGuides(
  scene: Scene,
  frame: { city: MapFrame; region: MapFrame | null },
  heightAt: HeightAt,
): LinesMesh[] {
  const { city, region } = frame;
  const [x0, z0] = [city.x0, city.z0];
  const [x1, z1] = [x0 + city.size, z0 + city.size];
  const step = GUIDE_GRID_STEP_M;
  const grid: Pt[][] = [];
  for (let x = Math.ceil(x0 / step) * step; x <= x1 + 1e-6; x += step)
    grid.push([
      [x, z0],
      [x, z1],
    ]);
  for (let z = Math.ceil(z0 / step) * step; z <= z1 + 1e-6; z += step)
    grid.push([
      [x0, z],
      [x1, z],
    ]);
  const meshes = [
    inked(lines(scene, 'edit/guides-grid', grid, heightAt), GUIDE_INKS.grid),
    inked(lines(scene, 'edit/guides-city', [frameRect(city)], heightAt), GUIDE_INKS.city),
  ];
  if (region)
    meshes.push(
      inked(lines(scene, 'edit/guides-region', [frameRect(region)], heightAt), GUIDE_INKS.region),
    );
  return meshes;
}
