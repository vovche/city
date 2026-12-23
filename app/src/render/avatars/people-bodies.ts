// Deterministic body-variant selection: the skeleton and clothing variant is picked from a stable id;
// players on foot use the teenager variants.
import { PEOPLE_VARIANTS } from './people-variants';

const TEEN_CATEGORIES = new Set(['teenGirl', 'teenBoy']);
const PLAYER_BODY_POOL = PEOPLE_VARIANTS.filter(v => TEEN_CATEGORIES.has(v.category)).map(
  v => v.id,
);

/** FNV-1a over UTF-16 code units: stable across sessions and platforms. */
export function hashBodyId(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Player body index (a teenager variant) derived only from the player id. */
export function playerBodyVariant(id: string): number {
  const pool = PLAYER_BODY_POOL.length > 0 ? PLAYER_BODY_POOL : [0];
  return pool[hashBodyId(id) % pool.length]!;
}

export { PLAYER_BODY_POOL };
