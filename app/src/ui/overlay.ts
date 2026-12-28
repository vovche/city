import './loading.css';
import { createArt } from '../start/art';
import {
  createLoadModel,
  LOADING_TEXT,
  RETRY_LOAD_TEXT,
  type LoadModel,
  type LoadStage,
  type LoadView,
} from './load-progress';

export interface Overlay {
  /** Real progress of one loading stage (fraction 0..1); see load-progress.ts. */
  setStage(stage: LoadStage, fraction: number): void;
  hideLoading(): void;
  /** The loading screen again, before the page starts anew. */
  showLoading(): void;
  /** Failure text plus a «Повторити» button that calls `onRetry`. */
  showError(text: string, onRetry: () => void, onBack?: () => void): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createOverlay(): Overlay {
  const model: LoadModel = createLoadModel();
  const loading = el('div', 'bell-load');
  loading.id = 'bell-loading';
  const panel = el('div', 'bell-load__panel');
  const headline = el('div', 'bell-load__headline', LOADING_TEXT);
  const percent = el('div', 'bell-load__percent');
  const track = el('div', 'bell-load__track');
  const fill = el('div', 'bell-load__fill');
  track.append(fill);
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-label', LOADING_TEXT);
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', '100');
  panel.append(headline, percent, track);
  loading.append(createArt(), panel);
  document.body.append(loading);

  const render = (view: LoadView): void => {
    percent.textContent = `${view.percent}%`;
    fill.style.width = `${view.percent}%`;
    track.setAttribute('aria-valuenow', String(view.percent));
  };
  render(model.view());

  return {
    setStage(stage, fraction) {
      model.set(stage, fraction);
      render(model.view());
    },
    hideLoading() {
      loading.remove();
    },
    showLoading() {
      if (!loading.isConnected) document.body.append(loading);
    },
    showError(text, onRetry, onBack) {
      panel.classList.add('bell-load__panel--error');
      const message = el('div', 'bell-load__headline', text);
      message.setAttribute('role', 'alert');
      const retry = el('button', 'bell-button', RETRY_LOAD_TEXT);
      retry.id = 'bell-load-retry';
      retry.type = 'button';
      retry.addEventListener('click', onRetry);
      panel.replaceChildren(message, retry);
      if (onBack) {
        const back = el('button', 'bell-button', 'До меню');
        back.id = 'bell-load-back';
        back.type = 'button';
        back.addEventListener('click', onBack);
        panel.append(back);
      }
      if (!loading.isConnected) document.body.append(loading);
    },
  };
}
