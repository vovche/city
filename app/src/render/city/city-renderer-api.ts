// What the renderer of the town takes and offers; city-renderer.ts does it.
import type { Scene } from '@babylonjs/core/scene';
import type { SkyHour } from '../light/sky-model';
import type { Weather } from '../../weather/state';
import type { FeatureList } from '../pace/features';
import type { RoadSpots } from './ground/road-spots';
import type { CityContext, CityLayer } from './city-layer';
import type { PassStats, ShowMode } from './city-pass';
import type { PageStore } from './page-store';
import type { SurfaceLibrary } from './surface-library';
import type { OpenMap, SharedMap } from './texture-units';

export interface CityRendererOptions {
  scene: Scene;
  /** Root of the map package, for its pictures. */
  root: string;
  /** Folder of the scanned surfaces only this town has, below the common ones. */
  townSurfaces?: string | undefined;
  hour: SkyHour;
  /** Side of a scanned surface, of its relief and of the sun map, pixels. */
  surfacePixels: number;
  reliefPixels: number;
  sunMapPixels: number;
  /** Poles, fences and signs end here, m. */
  smallReach: number;
  /** Bumps and pores end here, m. */
  reliefReach: number;
  /** Phones: shaders with `LEAN` leave out what a small picture does not show. */
  lean: boolean;
  /** The height map of the town is attached to the scene. */
  heightsReady: Promise<unknown>;
  /** Where optional features register. */
  features: FeatureList;
  /** Bytes sent to the GPU per frame while the game runs. */
  uploadBytes: number;
  /** The old context's handles stay invalid even after the browser restores the GPU. */
  graphicsLost?: AbortSignal;
  /** Scanned surfaces and pictures without compression, to compare. */
  plainLayers?: boolean | undefined;
  /** Wetness of the ground for a test, 0..1; else the weather decides. */
  wet?: number | undefined;
  /** One ingredient of the picture instead of it. */
  show?: ShowMode | undefined;
  onProblem(message: string): void;
}

export interface CityRenderer {
  readonly context: CityContext;
  readonly roadSpots?: RoadSpots;
  /** Draws it with the town from now on and disposes of it with the renderer. */
  add(layer: CityLayer): void;
  /** Draws the near sun map anew: something that casts shadows has changed. */
  refreshSun(): void;
  /** The light map of the town and its side in pixels, for what adds shade of its own to it. */
  readonly lightMap: WebGLTexture;
  readonly lightMapPixels: number;
  /** Gives every lit program another map; the caller keeps owning the texture. */
  setMap(name: OpenMap, texture: WebGLTexture): void;
  /** Puts a shared map on a texture unit, for programs that are not drawn by the pass. */
  bindMap(name: SharedMap, unit: number): void;
  /** Calls `after` in every frame behind the town and before Babylon draws. */
  onDrawn(after: () => void): void;
  /** Uploads a page and shows it instead of the one with the same id, see `PageStore.put`. */
  put: PageStore['put'];
  remove(id: string): void;
  /** How far the town reaches without a hole, m: everything beyond is lost in haze. */
  setEdge(distance: number): void;
  /** Rain and fog over the town; `wet`: how soaked the ground is, 0..1. */
  setWeather(weather: Weather, wet: number): void;
  /** Light and air of another hour, or one between two; the weather stays on top of it. */
  setHour(hour: SkyHour): void;
  /** Light of the town in the haze, added to the horizon. */
  setTownHaze(rgb: readonly [number, number, number]): void;
  /**
   * Bakes the shadows of the town for another sun, a slice per frame; they are not used until
   * `swapSun`. The answer tells whether they are done.
   */
  prepareSun(towards: SkyHour['towards']): () => boolean;
  /** Takes the prepared shadows: the light map and the near sun map turn to that sun. */
  swapSun(): void;
  /** Called after every new light map, for what adds shade of its own to it. */
  onLightBaked(hook: (lightMap: WebGLTexture, towards: SkyHour['towards']) => void): void;
  /** Land goes on behind the last tile from now on: no haze closes the view any more. */
  openEnd(): void;
  /** The loading screen is gone: from now on uploads leave the frames their time. */
  startPlay(): void;
  setHidden: PageStore['setHidden'];
  /** Every page on the GPU, by its id. */
  readonly pages: PageStore['shown'];
  /** GPU memory of the pages, those on their way included. */
  pageBytes(): number;
  /** `ms`: processor time of the last frame of the pass. */
  readonly stats: PassStats & { bytes: number; ms: number };
  /** The scanned surfaces: names in the order of their layers, and where to find one. */
  readonly surfaces: Pick<SurfaceLibrary, 'names' | 'surface'>;
  /** Everything it needs to draw without a stall is there; surfaces sharpen from now on. */
  ready(): Promise<void>;
  /** Off-screen work of the frame; before `scene.render()`. */
  prepareFrame(): void;
  setHiddenLayers(bits: number): void;
  /** Draws nothing of the town while the view is indoors; uploads go on. */
  setPaused(paused: boolean): void;
  dispose(): void;
}
