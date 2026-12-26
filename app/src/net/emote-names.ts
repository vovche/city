// Protocol-safe emote name mapping and Ukrainian quick phrases for friend rooms.
// No Babylon imports.
import type { ClipName } from '../render/avatars/people-clips';
import { EMOTES } from '../ui/emotes-panel';

export const QUICK_PHRASES: readonly string[] = [
  'Привіт!',
  'Гарна машина!',
  'Сідай!',
  'Їдемо на площу',
  'Чекай мене',
  'Дякую!',
  'Клас!',
  'Бувай!',
];

const BY_NAME = new Map<string, ClipName>();
const BY_CLIP = new Map<ClipName, number>();

EMOTES.forEach((emote, index) => {
  BY_NAME.set(encodeEmote(emote.clip), emote.clip);
  BY_CLIP.set(emote.clip, index + 1);
});

/** Replaces underscores with hyphens so clip names satisfy protocol.ts NAME validation. */
export function encodeEmote(clip: string): string {
  return clip.replaceAll('_', '-');
}

/** Resolves a protocol emote name strictly against known player EMOTES. */
export function decodeEmote(name: string): ClipName | null {
  return BY_NAME.get(name) ?? null;
}

/** 1-based index into EMOTES for numeric puppet channels; 0 when unknown. */
export function emoteIndex(clip: ClipName): number {
  return BY_CLIP.get(clip) ?? 0;
}

/** Resolves a 1-based EMOTES index back to its ClipName, or null if out of range. */
export function emoteByIndex(index: number): ClipName | null {
  if (!Number.isInteger(index) || index < 1 || index > EMOTES.length) return null;
  return EMOTES[index - 1]?.clip ?? null;
}

/** Returns the Ukrainian text for a quick phrase index, or null if out of range. */
export function phraseText(n: number): string | null {
  if (!Number.isInteger(n) || n < 0 || n >= QUICK_PHRASES.length) return null;
  return QUICK_PHRASES[n] ?? null;
}
