// The Strimka Lan bridge of Kamianets as something to fly under: the map keeps only its deck, so
// the girders, the legs and the columns are here. The numbers are those of the map: the ends of the
// deck from drive.json, `legsM` and `columnsM` from world/cities/kamianets/map/site.json, the depth
// of the girders and the slope of the legs from generator/viaducts.py (`_frame`). Pure.

export const LAN = {
  /** Ends of the deck: x, height, z. */
  from: [417.58, 54.59, 1667.14],
  to: [199.38, 40.23, 1974.95],
  halfWidth: 9.8,
  legsM: [122, 291],
  columnsM: [38.4, 56.4, 74.4, 92.4, 321, 339, 357],
  /** Depth of the girders between the legs and at them, m. */
  depth: 3.2,
  deep: 4.8,
  legSlope: 1.15,
  /** The two girders and their legs stand so far from the axis, m. */
  off: 9.8 * 0.55,
  railing: 1.1,
} as const;

const DX = LAN.to[0] - LAN.from[0];
const DZ = LAN.to[2] - LAN.from[2];
export const LAN_LENGTH_M = Math.hypot(DX, DZ);
const UX = DX / LAN_LENGTH_M;
const UZ = DZ / LAN_LENGTH_M;
/** Half the width of a slanted leg and of a column, m. */
const LEG_M = 0.8;
const COLUMN_M = 0.45;

export interface Point {
  x: number;
  z: number;
}

/** A place by the bridge: metres along it from the north end, and down the canyon to the west. */
export const byLan = (along: number, west: number): Point => ({
  x: LAN.from[0] + UX * along - UZ * west,
  z: LAN.from[2] + UZ * along + UX * west,
});

export function lanPlace(x: number, z: number): { along: number; west: number } {
  const rx = x - LAN.from[0];
  const rz = z - LAN.from[2];
  return { along: rx * UX + rz * UZ, west: rz * UX - rx * UZ };
}

export const lanDeck = (along: number): number =>
  LAN.from[1] + ((LAN.to[1] - LAN.from[1]) * along) / LAN_LENGTH_M;

/** The underside of the girders, m. */
export function lanBottom(along: number): number {
  const [a, b] = LAN.legsM;
  const middle = (a + b) / 2;
  const knots = [0, a, middle, b, LAN_LENGTH_M];
  const depths = [LAN.depth, LAN.deep, LAN.depth, LAN.deep, LAN.depth];
  let i = 1;
  while (i < knots.length - 1 && along > knots[i]!) i++;
  const t = Math.min(1, Math.max(0, (along - knots[i - 1]!) / (knots[i]! - knots[i - 1]!)));
  return lanDeck(along) - (depths[i - 1]! + (depths[i]! - depths[i - 1]!) * t);
}

/** Whether a body from `low` to `high`, `reach` wide, touches the bridge. Its top is for landing. */
export function hitsLan(x: number, z: number, low: number, high: number, reach: number): boolean {
  const { along, west } = lanPlace(x, z);
  if (along < 0 || along > LAN_LENGTH_M || Math.abs(west) > LAN.halfWidth + reach) return false;
  const bottom = lanBottom(along);
  if (high > bottom && low < lanDeck(along) - 0.5) return true;
  // The railing, from beside the deck.
  if (Math.abs(west) > LAN.halfWidth - reach && low < lanDeck(along) + LAN.railing && high > bottom)
    return true;
  if (low >= bottom || Math.abs(Math.abs(west) - LAN.off) > LEG_M + reach) return false;
  if (LAN.columnsM.some(at => Math.abs(along - at) < COLUMN_M + reach)) return true;
  return LAN.legsM.some((at, i) => {
    // The legs spread towards the banks on their way down.
    const top = lanBottom(at);
    const shift = (y: number) => at + (i ? 1 : -1) * ((top - y) / LAN.legSlope);
    const a = shift(Math.min(high, top));
    const b = shift(low);
    return along > Math.min(a, b) - LEG_M - reach && along < Math.max(a, b) + LEG_M + reach;
  });
}

export type LanPass = 'under' | 'over' | 'beside';

/** How a flight from `a` to `b` crosses the line of the bridge; null while it stays on one side. */
export function crossLan(a: Point & { y: number }, b: Point & { y: number }): LanPass | null {
  const from = lanPlace(a.x, a.z);
  const to = lanPlace(b.x, b.z);
  if (from.west < 0 === to.west < 0) return null;
  const t = from.west / (from.west - to.west);
  const along = from.along + (to.along - from.along) * t;
  const y = a.y + (b.y - a.y) * t;
  if (along < 0 || along > LAN_LENGTH_M) return 'beside';
  if (y > lanBottom(along)) return 'over';
  return along > LAN.legsM[0] && along < LAN.legsM[1] ? 'under' : 'beside';
}
