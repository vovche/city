// The scans the wall shader picks by itself, as constants of its source: layer, repeats per metre,
// one over their average grey (`SurfaceLibrary.defines` has every scan with its average colour).
import type { LookSources } from './look-table';

const COATS = {
  COAT_PLASTER: 'plaster_smooth',
  COAT_BRICK: 'brick_red',
  COAT_BRICK_PAINTED: 'brick_painted',
  COAT_SILICATE: 'brick_silicate',
  COAT_PANEL: 'panel_concrete',
  COAT_PLANKS: 'wood_planks',
  COAT_PROFILED: 'metal_profiled',
} as const;

export function coatDefines(
  sources: Pick<LookSources, 'surface'> & { readonly reliefSize: number },
): string[] {
  return [
    `RELIEF_LEVELS ${Math.log2(sources.reliefSize).toFixed(1)}`,
    ...Object.entries(COATS).map(([word, name]) => {
      const { layer, sizeM, mean } = sources.surface(name);
      const grey = (mean[0] + mean[1] + mean[2]) / 3;
      return `${word} vec3(${[layer, 1 / sizeM, 1 / Math.max(grey, 0.02)].map(v => v.toFixed(5)).join(', ')})`;
    }),
  ];
}
