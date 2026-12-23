// Visibility layers of the city (CB-L1) as dashboard switches.
import { LAYER_IDS, LAYER_LABELS, type LayerId } from '../render/layer-families';
import { element, switchRow, type Row } from './dashboard/controls';

export interface LayersPanelControls {
  get(): Readonly<Record<LayerId, boolean>>;
  set(id: LayerId, on: boolean): void;
}

const LAYERS_HINT = 'Що показувати в місті. Сховані будинки лишаються твердими.';

export function createLayerRows(options: {
  controls: LayersPanelControls;
  /** False until the city is loaded. */
  isAvailable(): boolean;
}): Row[] {
  const rows: Row[] = LAYER_IDS.map(id =>
    switchRow(`bell-layer-${id}`, LAYER_LABELS[id], {
      get: () => options.controls.get()[id],
      set: on => options.controls.set(id, on),
    }),
  );
  const hint = element('p', 'dash__note', LAYERS_HINT);
  return [{ element: hint, sync: () => undefined }, ...rows].map(row => ({
    element: row.element,
    sync() {
      row.element.hidden = !options.isAvailable();
      row.sync();
    },
  }));
}
