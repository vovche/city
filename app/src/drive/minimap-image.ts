// The minimap picture: 8192 × 8192 px, 268 MB once decoded. Phones hide the minimap, so the file is
// requested only when the minimap can be seen for the first time.

/** Body classes under which hud-parts.css and hud-regions.css do not show the minimap. */
export const MINIMAP_HIDING_CLASSES = [
  'bell--touch',
  'bell--minimal',
  'bell--no-minimap',
  'bell--hud-hidden',
] as const;

export interface MinimapImage {
  /**
   * Whether the minimap can be seen now. Call every frame: touch mode and the settings change
   * while driving. It reads classes only, because asking for the layout would force one.
   */
  visible(active: boolean): boolean;
  /** The decoded picture, null until it has arrived. */
  picture(): HTMLImageElement | null;
}

/** `onChange` asks for a redraw: the minimap has appeared or its picture has arrived. */
export function createMinimapImage(url: string, onChange: () => void): MinimapImage {
  let image: HTMLImageElement | null = null;
  let shown = false;

  const load = (): HTMLImageElement => {
    const next = new Image();
    next.decoding = 'async';
    next.src = url;
    next.addEventListener('load', onChange);
    return next;
  };

  return {
    visible(active) {
      const { classList } = document.body;
      const now = active && !MINIMAP_HIDING_CLASSES.some(name => classList.contains(name));
      if (now && !shown) {
        image ??= load();
        onChange();
      }
      shown = now;
      return now;
    },
    picture: () => (image?.complete && image.naturalWidth > 0 ? image : null),
  };
}
