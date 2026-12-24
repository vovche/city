// The mesh of a tuft: three upright cards of one or two storeys. The shader turns, leans and sizes
// them. Pure.

export const CARDS = 3;

export interface TuftMesh {
  /** Four signed bytes per corner: side -1 or 1, storey 0.., card, 0. */
  corners: Int8Array;
  indices: Uint8Array;
}

export function tuftMesh(storeys: number): TuftMesh {
  const corners: number[] = [];
  const indices: number[] = [];
  for (let card = 0; card < CARDS; card++) {
    const first = corners.length / 4;
    for (let y = 0; y <= storeys; y++) corners.push(-1, y, card, 0, 1, y, card, 0);
    for (let y = 0; y < storeys; y++) {
      const a = first + y * 2;
      indices.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  return { corners: Int8Array.from(corners), indices: Uint8Array.from(indices) };
}
