// Knockdown / WASTED banner of the solo city. Purely visual: the app blocks the controls.
import type { ImpactKind } from '../app/city-impacts';
import './city-impact.css';
import { mountHud, unmountHud } from './hud-regions';

export interface ImpactOverlay {
  show(kind: ImpactKind, secondsLeft: number, loading: boolean): void;
  hide(): void;
  dispose(): void;
}

const LOADING_TEXT = 'Завантажуємо місце відродження…';

const COPY: Record<ImpactKind, { title: string; detail: (seconds: number) => string }> = {
  car: { title: 'Тебе збила машина!', detail: () => 'Зараз підведешся…' },
  train: { title: 'WASTED', detail: seconds => `Відродження через ${seconds} с` },
  drowned: {
    title: 'WASTED',
    detail: seconds => `Машина на дні річки. Відродження через ${seconds} с`,
  },
  beaten: { title: 'WASTED', detail: seconds => `Прокинешся в іншому місці через ${seconds} с` },
};

export function createImpactOverlay(): ImpactOverlay {
  const root = document.createElement('div');
  root.id = 'bell-impact';
  root.className = 'bell-impact';
  root.hidden = true;
  const banner = document.createElement('div');
  banner.className = 'bell-impact__banner';
  const title = document.createElement('div');
  title.className = 'bell-impact__title';
  title.setAttribute('role', 'alert');
  const detail = document.createElement('div');
  detail.className = 'bell-impact__detail';
  banner.append(title, detail);
  root.append(banner);
  return {
    show(kind, secondsLeft, loading) {
      const copy = COPY[kind];
      if (root.dataset.kind !== kind) {
        root.dataset.kind = kind;
        // A knock is a notice among the others; the respawn screen covers the game.
        if (kind === 'car') mountHud(root, 'center');
        else {
          unmountHud(root);
          document.body.append(root);
        }
      }
      root.toggleAttribute('data-loading', loading);
      root.hidden = false;
      // Rewriting an alert repeats its announcement: change the title only for a new state.
      if (title.textContent !== copy.title) title.textContent = copy.title;
      detail.textContent = !loading
        ? copy.detail(secondsLeft)
        : secondsLeft > 0
          ? `${copy.detail(secondsLeft)} · ${LOADING_TEXT}`
          : LOADING_TEXT;
    },
    hide() {
      root.hidden = true;
      title.textContent = '';
    },
    dispose() {
      unmountHud(root);
    },
  };
}
