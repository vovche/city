// One Escape key for the whole game: it closes the topmost open panel, then lets the map editor
// cancel its tool, and only when nobody needs it opens the dashboard.

interface EscapeLayer {
  close(): void;
  /** Covers the game: every other key handler must stay quiet too. */
  modal: boolean;
}

const layers: EscapeLayer[] = [];

/** Registers an open panel; call the returned function when it closes. */
export function pushEscapeLayer(close: () => void, modal = false): () => void {
  const layer: EscapeLayer = { close, modal };
  layers.push(layer);
  return () => {
    const index = layers.indexOf(layer);
    if (index >= 0) layers.splice(index, 1);
  };
}

export const escapeLayerOpen = (): boolean => layers.length > 0;
export const modalOpen = (): boolean => layers.some(layer => layer.modal);

export function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export interface EscapeOptions {
  /** True while the map editor has something of its own to cancel. */
  neededElsewhere(): boolean;
  openDashboard(): void;
}

/** Install before any other capture listener (the editor's), so this one decides first. */
export function installEscape(options: EscapeOptions): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape') return;
    const top = layers.at(-1);
    if (!top && (options.neededElsewhere() || isTextField(event.target))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (top) top.close();
    else options.openDashboard();
  };
  addEventListener('keydown', onKeyDown, true);
  return () => removeEventListener('keydown', onKeyDown, true);
}
