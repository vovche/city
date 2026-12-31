// The words of the planetarium's show. Not a `bell-chip`: it shows on phones and in minimal too.
import type { SkyCaption } from '../site/planetarium/show';
import { mountHud, unmountHud } from './hud-regions';
import './sky-caption.css';

export function createSkyCaption() {
  const root = document.createElement('div');
  root.className = 'bell-sky';
  root.id = 'bell-planetarium-show';
  root.hidden = true;
  root.setAttribute('role', 'status');
  const [title, text, keys] = ['b', 'span', 'small'].map(tag => document.createElement(tag));
  root.append(title!, text!, keys!);
  mountHud(root, 'top-center', { order: 2 });
  let shown = '';
  return {
    show(caption: SkyCaption | null, touch: boolean): void {
      const next = caption ? `${caption.title}|${caption.action}|${touch}` : '';
      if (next === shown) return;
      shown = next;
      root.hidden = !caption;
      if (!caption) return;
      title!.textContent = caption.title;
      text!.textContent = caption.text;
      keys!.textContent = `${touch ? '«Далі»' : 'G'} — ${caption.action} · крок — встати`;
    },
    dispose(): void {
      unmountHud(root);
      root.remove();
    },
  };
}
