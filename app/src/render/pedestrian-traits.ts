// Who a pedestrian is besides their body: what they carry and how they pass the time. Derived from
// the id alone, so that spawning stays cheap and the same person never changes. No Babylon imports.
import type { PeopleCategory } from './avatars/people-variants';

export const HABITS = [
  'plain',
  'phone',
  'call',
  'bag',
  'groceries',
  'handbag',
  'bouquet',
  'backpack',
  'headphones',
  'iceCream',
  'balloon',
  'ball',
  'cane',
  'dog',
  'umbrella',
] as const;
export type Habit = (typeof HABITS)[number];

/** How common a habit is, out of 100; the rest walk with empty hands. */
const HABIT_SHARE: Record<PeopleCategory, readonly (readonly [Habit, number])[]> = {
  woman: [
    ['handbag', 24],
    ['bouquet', 12],
    ['bag', 14],
    ['groceries', 9],
    ['phone', 9],
    ['call', 7],
    ['dog', 8],
  ],
  man: [
    ['backpack', 16],
    ['groceries', 10],
    ['phone', 12],
    ['call', 9],
    ['bouquet', 6],
    ['bag', 8],
    ['dog', 11],
  ],
  teenGirl: [
    ['headphones', 18],
    ['phone', 20],
    ['backpack', 20],
    ['iceCream', 12],
    ['dog', 8],
  ],
  teenBoy: [
    ['headphones', 18],
    ['phone', 16],
    ['backpack', 22],
    ['ball', 12],
    ['iceCream', 8],
    ['dog', 8],
  ],
  girl: [
    ['balloon', 34],
    ['iceCream', 20],
    ['backpack', 24],
  ],
  boy: [
    ['balloon', 22],
    ['ball', 20],
    ['iceCream', 18],
    ['backpack', 22],
  ],
  oldWoman: [
    ['bag', 34],
    ['cane', 18],
    ['bouquet', 12],
    ['groceries', 14],
  ],
  oldMan: [
    ['cane', 34],
    ['bag', 16],
    ['groceries', 14],
    ['dog', 14],
  ],
};
/** People who open an umbrella while it rains, out of 100. */
const UMBRELLA_SHARE = 40;

/** FNV-1a over UTF-16 code units: stable across sessions and platforms. */
export function hashBodyId(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Even spread of 0 … 1 for a person; `salt` separates independent questions. */
export function personRoll(id: number, salt: number): number {
  let h = Math.imul(id ^ Math.imul(salt + 1, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const SALT_HABIT = 1;
const SALT_UMBRELLA = 2;

/** Runners keep their hands free; umbrellas are open only while it is `raining`. */
export function habitOf(
  id: number,
  category: PeopleCategory,
  running: boolean,
  raining: boolean,
): Habit {
  if (running) return category.startsWith('teen') ? 'headphones' : 'plain';
  const umbrella = raining && personRoll(id, SALT_UMBRELLA) * 100 < UMBRELLA_SHARE;
  let left = personRoll(id, SALT_HABIT) * 100;
  for (const [habit, share] of HABIT_SHARE[category]) {
    left -= share;
    // A dog keeps its hand on the lead whatever the weather.
    if (left < 0) return umbrella && habit !== 'dog' ? 'umbrella' : habit;
  }
  return umbrella ? 'umbrella' : 'plain';
}
