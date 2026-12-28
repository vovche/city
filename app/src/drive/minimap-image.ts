// The minimap picture: 8192 × 8192 px, 268 MB once decoded. Phones hide the minimap, so the file is
// requested only when the minimap can be seen for the first time.
import { watchMapImage, type MapImage } from '../ui/map-image';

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
  picture(): MapImage | null;
  dispose(): void;
}

/** `onChange` asks for a redraw: the minimap has appeared or its picture has arrived. */
export function createMinimapImage(url: string, onChange: () => void): MinimapImage {
  let image: MapImage | null = null;
  let release: (() => void) | undefined;
  let shown = false;

  return {
    visible(active) {
      const { classList } = document.body;
      const now = active && !MINIMAP_HIDING_CLASSES.some(name => classList.contains(name));
      const appearing = now && !shown;
      shown = now;
      if (!appearing) return now;
      if (!image) {
        // A new watcher retries a failed image. Subscribe first to keep a pending request alive.
        const previous = release;
        release = undefined;
        release = watchMapImage(url, picture => {
          image = picture;
          // A cached picture arrives synchronously. Redraw it below once we can release it.
          if (release) onChange();
        });
        previous?.();
      }
      onChange();
      return now;
    },
    picture: () => image,
    dispose() {
      release?.();
      image = null;
    },
  };
}
