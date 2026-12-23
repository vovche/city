// Visibility layers before and after the map is in: the URL beats the saved state and is never
// written back.
import {
  loadLayerState,
  parseLayersParam,
  saveLayerState,
  type LayerState,
} from '../render/layers';
import type { LayerControls, Session } from './session';

export function createLayerControls(
  s: Session,
  storage: Storage | null,
  search: string,
): { controls: LayerControls; initial: LayerState } {
  const saved = loadLayerState(storage);
  const url = parseLayersParam(search);
  for (const token of url.unknown) s.errors.push(`layers: невідомий шар «${token}»`);
  const initial = { ...saved, ...url.states };
  return {
    initial,
    controls: {
      get: () => s.layers?.get() ?? initial,
      set(id, on) {
        saved[id] = on;
        saveLayerState(storage, saved);
        if (s.layers) s.layers.set(id, on);
        else initial[id] = on;
      },
    },
  };
}
