// The key list on its own: F1 over the running game, F1 or Escape closes it.
import './hotkeys-popup.css';
import { element } from './dashboard/controls';
import { createHelp } from './dashboard/help';

export interface HotkeysPopup {
  toggle(): void;
  dispose(): void;
}

export function createHotkeysPopup(onOpenChange: (open: boolean) => void): HotkeysPopup {
  const dialog = element('dialog', 'keys-popup');
  dialog.id = 'bell-hotkeys';
  dialog.setAttribute('aria-label', 'Гарячі клавіші');
  const close = element('button', 'city-button city-button--on', 'Закрити');
  close.type = 'button';
  close.addEventListener('click', () => dialog.close());
  dialog.append(createHelp().element, close);
  dialog.addEventListener('close', () => onOpenChange(false));
  document.body.append(dialog);
  return {
    toggle() {
      if (dialog.open) return dialog.close();
      onOpenChange(true);
      dialog.showModal();
    },
    dispose: () => dialog.remove(),
  };
}
