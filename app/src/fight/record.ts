// Bouts won in a row at the arena, and the longest row, kept in the storage of the browser.
const KEY = 'bell.arena';

export interface ArenaRecord {
  row(): number;
  best(): number;
  /** The end of a bout; true when the row is the longest so far. */
  keep(won: boolean): boolean;
}

export function createArenaRecord(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
): ArenaRecord {
  const count = (text: string | undefined): number => {
    const n = Math.floor(Number(text));
    return n > 0 && n < 1e6 ? n : 0;
  };
  const saved = (storage?.getItem(KEY) ?? '').split(' ');
  let row = count(saved[0]);
  let best = Math.max(row, count(saved[1]));
  return {
    row: () => row,
    best: () => best,
    keep(won) {
      row = won ? row + 1 : 0;
      const longest = row > best;
      if (longest) best = row;
      try {
        storage?.setItem(KEY, `${row} ${best}`);
      } catch {
        // Storage is full or forbidden: the row lives until the page goes.
      }
      return longest;
    },
  };
}
