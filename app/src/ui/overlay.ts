import './loading.css';
import { loadingOptions } from './loading-options';
import { createArt } from '../start/art';
import { pageTown } from '../app/town-choice';
import {
  createLoadModel,
  LOADING_TEXT,
  RESTORING_TEXT,
  RETRY_LOAD_TEXT,
  SLOW_LOAD_MS,
  type LoadModel,
  type LoadStage,
  type LoadView,
} from './load-progress';

export interface Overlay {
  /** Real progress of one loading stage (fraction 0..1); see load-progress.ts. */
  setStage(stage: LoadStage, fraction: number): void;
  connect?: ReturnType<typeof loadingOptions>;
  hideLoading(): void;
  /** The graphics context was lost. Keep the scene covered until the restart. */
  showRestoring(): void;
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

function action(id: string, text: string, click: () => void): HTMLButtonElement {
  const button = el('button', 'bell-button', text);
  button.type = 'button';
  button.id = id;
  button.addEventListener('click', click);
  return button;
}

export function createOverlay(quick = false): Overlay {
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
  loading.append(createArt(pageTown()), panel);
  document.body.append(loading);

  let restoring = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let choices: HTMLElement | undefined;
  function cancelWait() {
    clearTimeout(timer);
    choices?.remove();
    choices = undefined;
  }
  function waitForProgress() {
    cancelWait();
    if (!track.isConnected) return;
    timer = setTimeout(() => {
      choices = el('div', 'bell-load__choices');
      const hint = el('div', 'bell-load__hint', 'Можна зачекати або почати знову.');
      hint.setAttribute('role', 'status');
      choices.append(
        hint,
        action('bell-load-restart', 'Перезапустити', () => location.reload()),
        action('bell-load-back', 'До меню', () => location.assign('/')),
      );
      panel.append(choices);
    }, SLOW_LOAD_MS);
  }

  const render = (view: LoadView): void => {
    if (track.getAttribute('aria-valuenow') === String(view.percent)) return;
    percent.textContent = `${view.percent}%`;
    fill.style.width = `${view.percent}%`;
    track.setAttribute('aria-valuenow', String(view.percent));
    waitForProgress();
  };
  render(model.view());

  return {
    ...(quick && { connect: loadingOptions(loading) }),
    setStage(stage, fraction) {
      if (restoring) return;
      model.set(stage, fraction);
      render(model.view());
    },
    hideLoading() {
      if (restoring) return;
      cancelWait();
      loading.remove();
    },
    showRestoring() {
      if (!track.parentElement) return;
      restoring = true;
      headline.textContent = RESTORING_TEXT;
      percent.textContent = '';
      track.setAttribute('aria-label', RESTORING_TEXT);
      track.removeAttribute('aria-valuenow');
      fill.style.removeProperty('width');
      if (!loading.isConnected) document.body.append(loading);
      waitForProgress();
    },
    showError(text, onRetry, onBack) {
      cancelWait();
      panel.classList.add('bell-load__panel--error');
      const message = el('div', 'bell-load__headline', text);
      message.setAttribute('role', 'alert');
      panel.replaceChildren(message, action('bell-load-retry', RETRY_LOAD_TEXT, onRetry));
      if (onBack) panel.append(action('bell-load-back', 'До меню', onBack));
      if (!loading.isConnected) document.body.append(loading);
    },
  };
}
