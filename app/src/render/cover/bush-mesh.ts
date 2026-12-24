// The mesh of a bush: cards of leaves on a dome. The first ones alone make a bush for the distance.
// Pure.

/** Cards near the player and far away. */
export const BUSH_CARDS = { near: 22, far: 8 } as const;
/** Bytes per corner: direction of the card and its number, then corner, turn and tilt. */
export const BUSH_CORNER_BYTES = 8;

export interface BushMesh {
  corners: Int8Array;
  indices: Uint16Array;
}

export function bushMesh(): BushMesh {
  const corners: number[] = [];
  const indices: number[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let card = 0; card < BUSH_CARDS.near; card++) {
    const first = corners.length / BUSH_CORNER_BYTES;
    // Two spirals over the dome: the far bush is whole by itself.
    const [i, count] =
      card < BUSH_CARDS.far
        ? [card, BUSH_CARDS.far]
        : [card - BUSH_CARDS.far, BUSH_CARDS.near - BUSH_CARDS.far];
    const y = 1 - (1.62 * (i + 0.5)) / count;
    const flat = Math.sqrt(1 - y * y);
    const turn = i * golden + (card < BUSH_CARDS.far ? 0 : 1.1);
    const direction = [Math.cos(turn) * flat, y, Math.sin(turn) * flat].map(v =>
      Math.round(v * 127),
    );
    const spin = Math.round((((card * 0.618) % 1) * 2 - 1) * 127);
    const tilt = (card % 2 ? 1 : -1) * (y < 0 ? 12 : card % 3 === 2 ? 70 : 35);
    for (const [x, up] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const)
      corners.push(...direction, card, x, up, spin, tilt);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  return { corners: Int8Array.from(corners), indices: Uint16Array.from(indices) };
}
