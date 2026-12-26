// Friends room social state: chat panel, quick phrases, speech bubbles, and remote emotes.
import type { Session } from '../app/session';
import { decodeEmote, emoteIndex, encodeEmote, phraseText } from '../net/emote-names';
import type { Player } from '../net/protocol';
import type { RoomLink } from '../net/room-link';
import { createFriendsChat } from '../ui/friends/chat';

const BUBBLE_MS = 6_000;
const BUBBLE_MAX = 60;
const EMOTE_MAX_MS = 12_000;

interface Bubble {
  text: string;
  until: number;
}

export interface RemoteEmote {
  index: number;
  startedAt: number;
}

export interface FriendsSocial {
  reset(): void;
  clear(id: number): void;
  prune(players: ReadonlyMap<number, Player>, now: number): void;
  bubble(id: number, now: number): string;
  emote(id: number, now: number): RemoteEmote | null;
  dispose(): void;
}

function clipBubble(text: string): string {
  const chars = [...text];
  if (chars.length <= BUBBLE_MAX) return text;
  return chars.slice(0, BUBBLE_MAX - 1).join('') + '…';
}

export function createFriendsSocial(s: Session, link: RoomLink): FriendsSocial {
  const bubbles = new Map<number, Bubble>();
  const emotes = new Map<number, RemoteEmote>();
  let sentEmote = false;

  const chat = createFriendsChat({
    onSend: text => link.event({ k: 'chat', text }),
    onPhrase: index => link.event({ k: 'phrase', n: index }),
    onFocus: owned => s.setKeyboardOwner('chat', owned),
  });

  const onKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    const typing =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable);
    const towHint = s.driveActive ? document.getElementById('bell-stuck-hint') : null;
    if (towHint && towHint.style.display !== 'none') return;
    if (
      event.code === 'KeyT' &&
      !event.repeat &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !typing &&
      !s.keyboardOwned()
    ) {
      event.preventDefault();
      chat.open();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  s.emotes?.setListener(clip => {
    if (clip && emoteIndex(clip) > 0) {
      link.event({ k: 'emote', name: encodeEmote(clip) });
      sentEmote = true;
      return;
    }
    if (sentEmote) {
      link.event({ k: 'emote', name: 'none' });
      sentEmote = false;
    }
  });

  link.onEvent = (by, _at, e) => {
    const nick = link.players.get(by)?.nick ?? '';
    if (!nick) return;
    const now = performance.now();
    if (e.k === 'chat') {
      chat.append(nick, e.text, by === link.you);
      if (by !== link.you) bubbles.set(by, { text: clipBubble(e.text), until: now + BUBBLE_MS });
      return;
    }
    if (e.k === 'phrase') {
      const text = phraseText(e.n);
      if (!text) return;
      chat.append(nick, text, by === link.you);
      if (by !== link.you) bubbles.set(by, { text: clipBubble(text), until: now + BUBBLE_MS });
      return;
    }
    if (e.k === 'emote') {
      if (by === link.you) return;
      if (e.name === 'none') {
        emotes.delete(by);
        return;
      }
      const clip = decodeEmote(e.name);
      if (clip) {
        const index = emoteIndex(clip);
        if (index > 0) emotes.set(by, { index, startedAt: now });
      }
    }
  };

  return {
    reset() {
      bubbles.clear();
      emotes.clear();
      sentEmote = false;
    },
    clear(id) {
      bubbles.delete(id);
      emotes.delete(id);
    },
    prune(players, now) {
      for (const [id, entry] of bubbles) {
        if (!players.has(id) || now >= entry.until) bubbles.delete(id);
      }
      for (const [id, entry] of emotes) {
        if (!players.has(id) || now - entry.startedAt >= EMOTE_MAX_MS) emotes.delete(id);
      }
    },
    bubble(id, now) {
      const entry = bubbles.get(id);
      if (!entry) return '';
      if (now >= entry.until) {
        bubbles.delete(id);
        return '';
      }
      return ' · «' + entry.text + '»';
    },
    emote(id, now) {
      const entry = emotes.get(id);
      if (!entry) return null;
      if (now - entry.startedAt >= EMOTE_MAX_MS) {
        emotes.delete(id);
        return null;
      }
      return entry;
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      s.emotes?.setListener(null);
      link.onEvent = undefined;
      chat.dispose();
      s.setKeyboardOwner('chat', false);
      bubbles.clear();
      emotes.clear();
      sentEmote = false;
    },
  };
}
