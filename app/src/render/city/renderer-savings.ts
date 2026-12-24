// What the renderer of the town can do without when frames get late, and what its maps weigh.
import { FRAME } from '../light/frame-block';
import { LIGHT_MAP_PIXELS } from '../light/light-map';
import type { CityRendererOptions } from './city-renderer-api';
import { textureBytes, type MemoryLedger } from './memory-ledger';
import type { PageView } from './page-view';

export interface SavingParts {
  options: CityRendererOptions;
  values: Float32Array;
  view: PageView;
  /** Makes the near sun map anew with another side. */
  resizeSunMap(pixels: number): void;
}

export function offerSavings({ options, values, view, resizeSunMap }: SavingParts): void {
  const { features } = options;
  features.add({
    name: 'карта сонця',
    priority: 30,
    steps: 1,
    savesMs: 0.8,
    apply: step => resizeSunMap(options.sunMapPixels >> step),
  });
  if (options.reliefReach)
    features.add({
      name: 'рельєф',
      priority: 40,
      steps: 2,
      savesMs: 0.4,
      apply: step => void (values[FRAME.misc + 1] = options.reliefReach * (1 - step / 2)),
    });
  features.add({
    name: 'дрібниці вдалині',
    priority: 45,
    steps: 1,
    savesMs: 0.4,
    apply(step) {
      view.smallReach = options.smallReach * (step ? 0.6 : 1);
      values[FRAME.misc] = view.smallReach;
    },
  });
}

export interface WeighedMaps {
  pages: () => number;
  spare: () => number;
  arrays: () => number;
  heightPixels: number;
  sunMapPixels: () => number;
}

export function weighMaps(memory: MemoryLedger, maps: WeighedMaps): void {
  memory.add('pages', 'плитки', maps.pages);
  memory.add('pages', 'вільні буфери', maps.spare);
  memory.add('arrays', 'поверхні й картинки', maps.arrays);
  memory.add('maps', 'карта світла', () => textureBytes(LIGHT_MAP_PIXELS));
  memory.add('maps', 'карта висот', () => maps.heightPixels ** 2 * 4);
  memory.add('maps', 'карта сонця', () => maps.sunMapPixels() ** 2 * 4);
}
