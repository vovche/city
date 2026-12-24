// Hands out the rows of the bone texture. The row of somebody who left stays in the index list until
// the list is rebuilt, so it goes to nobody else before that: they would be drawn with the old body.
export interface CrowdRowPool {
  free(): number;
  /** The lowest free row: that keeps the part of the texture sent every frame short. */
  take(): number;
  /** The owner left, but the index list still names the row. */
  retire(row: number): void;
  /** The index list was rebuilt: retired rows are free again. */
  release(): void;
}

export function createCrowdRowPool(count: number): CrowdRowPool {
  const rows = Array.from({ length: count }, (_, i) => i);
  const retired: number[] = [];
  return {
    free: () => rows.length,
    take() {
      let best = 0;
      for (let i = 1; i < rows.length; i++) if (rows[i]! < rows[best]!) best = i;
      return rows.splice(best, 1)[0]!;
    },
    retire: row => void retired.push(row),
    release() {
      for (const row of retired) rows.push(row);
      retired.length = 0;
    },
  };
}
