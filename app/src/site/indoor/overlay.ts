// The words on the screen at a walkable site: the hint at the doors and the pause while entering.
import { mountHud, unmountHud } from '../../ui/hud-regions';

export interface SiteOverlay {
  hint(text: string | null): void;
  /** A dark veil over the screen; without a text it fades away. */
  veil(text: string | null): void;
  /** Whether the veil is up. */
  veiled(): boolean;
  dispose(): void;
}

/** `id` names the elements: `bell-<id>-hint` and `bell-<id>-veil`. */
export function createSiteOverlay(id: string): SiteOverlay {
  const hint = document.createElement('div');
  hint.className = 'bell-chip';
  hint.id = `bell-${id}-hint`;
  hint.style.display = 'none';
  mountHud(hint, 'bottom');
  const veil = document.createElement('div');
  veil.id = `bell-${id}-veil`;
  veil.style.cssText =
    'position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;' +
    'background:#14100b;color:#f4e6c2;font:600 22px system-ui,sans-serif;pointer-events:none;' +
    'opacity:0;transition:opacity .35s;visibility:hidden';
  document.body.append(veil);
  let shown: string | null = null;
  return {
    hint(text) {
      if (text === shown) return;
      shown = text;
      hint.textContent = text ?? '';
      hint.style.display = text ? '' : 'none';
    },
    veil(text) {
      if (text) veil.textContent = text;
      veil.style.opacity = text ? '1' : '0';
      veil.style.visibility = text ? 'visible' : 'hidden';
      veil.style.transition = text ? 'opacity .15s' : 'opacity .5s, visibility 0s .5s';
    },
    veiled: () => veil.style.opacity.startsWith('1'),
    dispose() {
      unmountHud(hint);
      veil.remove();
    },
  };
}
