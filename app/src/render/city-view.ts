// Three views of one city scene (editor only):
//   reality   — the shipped classic look, used for comparison;
//   urban     — semantic procedural palette: grass, asphalt, paving, yards, natural roofs and
//               walls, green foliage (the default in the city editor);
//   blueprint — light paper base with ink contours/road network in the overlays, grid and sizes.
// The material plugin (city-view-plugin.ts) is uniform-gated, attached only while the editor is
// open, and leaves the default game look untouched (`reality` is its no-op state). Material
// classes live in city-view-classify.ts and are re-exported here.
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';

export {
  VIEW_CATEGORY,
  ROOF_FAMILY,
  cityViewLook,
  cityViewLookFor,
  parseCityMaterialName,
  type CityViewLook,
} from './city-view-classify';

export const CITY_VIEW_MODES = ['reality', 'urban', 'blueprint'] as const;
export type CityViewMode = (typeof CITY_VIEW_MODES)[number];
export const DEFAULT_CITY_VIEW_MODE: CityViewMode = 'urban';

export const CITY_VIEW_LABELS: Readonly<Record<CityViewMode, string>> = {
  reality: 'Реальність',
  urban: 'Містобудування',
  blueprint: 'Креслення',
};

/** Compact button captions for narrow screens; the full label stays in title/aria-label. */
export const CITY_VIEW_SHORT_LABELS: Readonly<Record<CityViewMode, string>> = {
  reality: 'Реал.',
  urban: 'Місто',
  blueprint: 'Кресл.',
};

export const CITY_VIEW_NOTES: Readonly<Record<CityViewMode, string>> = {
  reality: 'Класичний вигляд гри',
  urban: 'Трава, асфальт, двори, ділянки',
  blueprint: 'Основа, контури, мережі, сітка 1 км',
};

const modeByScene = new WeakMap<Scene, CityViewMode>();
interface SavedCanvasLook {
  clear: Color4;
  fog: Color3;
}
const savedCanvas = new WeakMap<Scene, SavedCanvasLook>();

export const BLUEPRINT_CLEAR: readonly [number, number, number] = [0.955, 0.945, 0.915];
export const BLUEPRINT_FOG: readonly [number, number, number] = [0.935, 0.925, 0.885];

export function cityViewMode(scene: Scene): CityViewMode {
  return modeByScene.get(scene) ?? 'reality';
}

function saveNaturalCanvas(scene: Scene): void {
  const { clearColor: c, fogColor: f } = scene;
  savedCanvas.set(scene, { clear: new Color4(c.r, c.g, c.b, c.a), fog: new Color3(f.r, f.g, f.b) });
}

function applyBlueprintCanvas(scene: Scene): void {
  scene.clearColor.set(BLUEPRINT_CLEAR[0], BLUEPRINT_CLEAR[1], BLUEPRINT_CLEAR[2], 1);
  scene.fogColor.set(BLUEPRINT_FOG[0], BLUEPRINT_FOG[1], BLUEPRINT_FOG[2]);
}

/**
 * Switches the editor view. Reality is the untouched classic look; urban leaves scene sky/fog
 * natural; blueprint saves the natural canvas colours and paints the paper background.
 */
export function setCityViewMode(scene: Scene, mode: CityViewMode): void {
  const previous = cityViewMode(scene);
  if (previous === mode) return;
  if (previous === 'blueprint') {
    const saved = savedCanvas.get(scene);
    if (saved) {
      scene.clearColor.set(saved.clear.r, saved.clear.g, saved.clear.b, saved.clear.a);
      scene.fogColor.set(saved.fog.r, saved.fog.g, saved.fog.b);
      savedCanvas.delete(scene);
    }
  }
  modeByScene.set(scene, mode);
  if (mode === 'blueprint') {
    saveNaturalCanvas(scene);
    applyBlueprintCanvas(scene);
  }
}

/** Called after classic-look re-applies the natural sky palette (quality/night change). */
export function updateCityViewNaturalLook(scene: Scene): void {
  if (cityViewMode(scene) !== 'blueprint') return;
  saveNaturalCanvas(scene);
  applyBlueprintCanvas(scene);
}
