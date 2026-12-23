// The «Шари» group of the settings dialog (CB-L1): one checkbox per visibility layer. The panel
// only talks to a small controller interface, so it is usable by the game and by the map editor.
import { LAYER_IDS, LAYER_LABELS, type LayerId } from '../render/layer-families';

export interface LayersPanelControls {
  get(): Readonly<Record<LayerId, boolean>>;
  set(id: LayerId, on: boolean): void;
}

export interface LayersPanelOptions {
  controls: LayersPanelControls;
  /** Called after a change so the owner can persist the state. */
  onChange?(state: Readonly<Record<LayerId, boolean>>): void;
  /** The group is for the Okhtyrka city only; false hides it. */
  isAvailable(): boolean;
}

export interface LayersPanel {
  element: HTMLElement;
  sync(): void;
}

export const LAYERS_HINT = 'Сховані будинки лишаються твердими.';

export function createLayersPanel(options: LayersPanelOptions): LayersPanel {
  const section = document.createElement('section');
  section.className = 'bell-settings__group bell-layers';
  section.dataset.group = 'layers';
  const caption = document.createElement('h3');
  caption.className = 'bell-settings__caption';
  caption.textContent = 'Шари';
  section.append(caption);

  const boxes = new Map<LayerId, HTMLInputElement>();
  for (const id of LAYER_IDS) {
    const row = document.createElement('label');
    row.className = 'bell-settings__check bell-layers__row';
    row.htmlFor = `bell-layer-${id}`;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = `bell-layer-${id}`;
    input.addEventListener('change', () => {
      options.controls.set(id, input.checked);
      options.onChange?.(options.controls.get());
    });
    const text = document.createElement('span');
    text.textContent = LAYER_LABELS[id];
    row.append(input, text);
    section.append(row);
    boxes.set(id, input);
  }
  const hint = document.createElement('p');
  hint.className = 'bell-settings__note bell-layers__hint';
  hint.textContent = LAYERS_HINT;
  section.append(hint);

  const sync = (): void => {
    section.hidden = !options.isAvailable();
    const state = options.controls.get();
    for (const [id, input] of boxes) input.checked = state[id];
  };
  sync();
  return { element: section, sync };
}
