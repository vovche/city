// Compact room chat and quick phrases UI for playing with friends.
import './chat.css';
import { QUICK_PHRASES } from '../../net/emote-names';
import { CHAT_MAX } from '../../net/protocol';
import { pushEscapeLayer } from '../escape';
import { mountHud, unmountHud } from '../hud-regions';

export interface FriendsChat {
  append(nick: string, text: string, own: boolean): void;
  open(): void;
  close(): void;
  isOpen(): boolean;
  dispose(): void;
}

export interface FriendsChatOptions {
  onSend(text: string): void;
  onPhrase(index: number): void;
  onFocus(owned: boolean): void;
  mount?: (el: HTMLElement) => () => void;
}

const MAX_MESSAGES = 30;
const FADE_MS = 8_000;

export function createFriendsChat(options: FriendsChatOptions): FriendsChat {
  const root = document.createElement('section');
  root.className = 'friend-chat';
  root.setAttribute('aria-label', 'Чат кімнати');

  const feed = document.createElement('div');
  feed.className = 'friend-chat__feed';
  feed.setAttribute('role', 'log');
  feed.setAttribute('aria-live', 'polite');

  const bar = document.createElement('div');
  bar.className = 'friend-chat__bar';

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'friend-chat__toggle';
  toggle.setAttribute('aria-expanded', 'false');
  const toggleLabel = document.createElement('span');
  toggleLabel.textContent = 'Чат';
  const toggleKey = document.createElement('kbd');
  toggleKey.textContent = 'T';
  const badge = document.createElement('span');
  badge.className = 'friend-chat__badge';
  badge.hidden = true;
  toggle.append(toggleLabel, toggleKey, badge);
  bar.append(toggle);

  const panel = document.createElement('div');
  panel.className = 'friend-chat__panel';
  panel.hidden = true;

  const head = document.createElement('div');
  head.className = 'friend-chat__head';
  const title = document.createElement('span');
  title.textContent = 'Чат';
  const shut = document.createElement('button');
  shut.type = 'button';
  shut.className = 'friend-chat__close';
  shut.textContent = '✕';
  shut.setAttribute('aria-label', 'Закрити чат');
  head.append(title, shut);

  const phrases = document.createElement('div');
  phrases.className = 'friend-chat__phrases';
  QUICK_PHRASES.forEach((label, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'friend-chat__phrase';
    button.textContent = label;
    button.onclick = () => options.onPhrase(index);
    phrases.append(button);
  });

  const form = document.createElement('form');
  form.className = 'friend-chat__form';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'friend-chat__input';
  input.maxLength = CHAT_MAX;
  input.placeholder = 'Написати повідомлення...';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', 'Повідомлення');
  const send = document.createElement('button');
  send.type = 'submit';
  send.className = 'friend-chat__send';
  send.textContent = 'Надіслати';
  form.append(input, send);

  panel.append(head, phrases, form);
  root.append(feed, panel, bar);

  const unmount = options.mount
    ? options.mount(root)
    : (() => {
        mountHud(root, 'left', { order: 3 });
        return () => unmountHud(root);
      })();

  let opened = false;
  let disposed = false;
  let unread = 0;
  let leaveEscape: (() => void) | null = null;
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const updateUnread = (): void => {
    badge.hidden = unread <= 0 || opened;
    badge.textContent = unread > 9 ? '9+' : String(unread);
  };

  const scheduleFade = (row: HTMLElement): void => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      row.classList.add('friend-chat__msg--stale');
    }, FADE_MS);
    timers.add(timer);
  };

  const submit = (): void => {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    options.onSend(text);
  };

  const close = (): void => {
    if (!opened) return;
    opened = false;
    root.classList.remove('friend-chat--open');
    panel.hidden = true;
    bar.hidden = false;
    toggle.setAttribute('aria-expanded', 'false');
    leaveEscape?.();
    leaveEscape = null;
    if (document.activeElement === input) input.blur();
    options.onFocus(false);
    updateUnread();
  };

  const open = (): void => {
    if (disposed) return;
    if (opened) {
      input.focus();
      return;
    }
    opened = true;
    unread = 0;
    root.classList.add('friend-chat--open');
    panel.hidden = false;
    bar.hidden = true;
    toggle.setAttribute('aria-expanded', 'true');
    updateUnread();
    feed.scrollTop = feed.scrollHeight;
    leaveEscape = pushEscapeLayer(close);
    options.onFocus(true);
    input.focus();
  };

  toggle.onclick = () => (opened ? close() : open());
  shut.onclick = close;
  form.onsubmit = event => {
    event.preventDefault();
    submit();
  };
  input.addEventListener('keydown', event => {
    // Capture-phase Escape is already handled by pushEscapeLayer in ui/escape.ts.
    event.stopPropagation();
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      submit();
    }
  });

  return {
    append(nick, text, own) {
      if (disposed) return;
      const row = document.createElement('div');
      row.className = own ? 'friend-chat__msg friend-chat__msg--own' : 'friend-chat__msg';
      const author = document.createElement('span');
      author.className = 'friend-chat__nick';
      author.textContent = nick;
      const sep = document.createElement('span');
      sep.className = 'friend-chat__sep';
      sep.textContent = ': ';
      const body = document.createElement('span');
      body.className = 'friend-chat__text';
      body.textContent = text;
      row.append(author, sep, body);
      feed.append(row);
      while (feed.childElementCount > MAX_MESSAGES) feed.firstElementChild?.remove();
      feed.scrollTop = feed.scrollHeight;
      scheduleFade(row);
      if (!opened && !own) {
        unread += 1;
        updateUnread();
      }
    },
    open,
    close,
    isOpen: () => opened,
    dispose() {
      if (disposed) return;
      close();
      disposed = true;
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      unmount();
    },
  };
}
