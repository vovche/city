// The round fullscreen button of the top-right HUD row. State follows fullscreenchange.
import { isFullscreen, toggleFullscreen } from './fullscreen';

export function createFullscreenButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'bell-fullscreen-toggle';
  button.className = 'bell-hud-button bell-hud-button--fullscreen';
  button.textContent = '⛶';
  button.setAttribute('aria-label', 'Повний екран');
  button.title = 'Повний екран';
  const sync = (): void => {
    const active = isFullscreen();
    const label = active ? 'Вийти з повноекранного режиму' : 'Повний екран';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.classList.toggle('bell-hud-button--on', active);
  };
  button.addEventListener('click', () => {
    void toggleFullscreen().then(sync);
  });
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  sync();
  return button;
}
