// Scalp mask for baked MakeHuman bodies: 0..1 weights marking scalp under sparse
// hair cards so skin takes hair colour. Body/hair share bind space; pure math.
/** NEAR: weight 1 within this distance; FADE: linear falloff to 0 beyond. */
export const SCALP_NEAR_M = 0.02;
export const SCALP_FADE_M = 0.015;
export const SCALP_CELL_M = 0.02; // uniform grid cell over hair vertices
const LONG_HAIR_STYLES: ReadonlySet<string> = new Set(['long01', 'ponytail01', 'braid01', 'bob02']);
const SHORT_GUARD_FRACTION = 0.25;
const LONG_GUARD_DROP_M = 0.12;
/**
 * Brow-line safety: baked MakeHuman eyes/brows sit 0.077–0.103 m below the head
 * top across all 28 variants; both brief thresholds land lower on the baked
 * bodies (short04/body-00: 1.450 vs brow 1.505). Keep only the crown cap above
 * headTopY - 6.5 cm (the hairline; still ≥1.2 cm above the highest brow) — clear of brow, forehead, ears and neck on every variant.
 */
export const SCALP_TOP_MARGIN_M = 0.065;
const SCALP_WEIGHT_GAIN = 1.5;
export type ScalpOptions = { style?: string | null };
const HAIR_DISABLES_SCALP: ReadonlySet<string> = new Set(['none', 'fedora']);
/** 0..1 weight per body vertex: 1 within NEAR of hair, fading over FADE beyond. */
export function computeScalpWeights(
  bodyPositions: Float32Array,
  hairPositions: Float32Array,
  opts: ScalpOptions = {},
): Float32Array {
  const bodyCount = Math.floor(bodyPositions.length / 3);
  const weights = new Float32Array(bodyCount);
  const style = opts.style;
  const hairCount = Math.floor(hairPositions.length / 3);
  if (bodyCount === 0 || hairCount === 0 || style === null) return weights;
  if (style !== undefined && HAIR_DISABLES_SCALP.has(style)) return weights;
  let hairMinY = Infinity;
  let hairMaxY = -Infinity;
  for (let h = 0; h < hairCount; h++) {
    const y = hairPositions[h * 3 + 1]!;
    hairMinY = Math.min(hairMinY, y);
    hairMaxY = Math.max(hairMaxY, y);
  }
  let headTopY = -Infinity;
  for (let b = 0; b < bodyCount; b++) headTopY = Math.max(headTopY, bodyPositions[b * 3 + 1]!);
  const briefGuard =
    style !== undefined && LONG_HAIR_STYLES.has(style)
      ? headTopY - LONG_GUARD_DROP_M
      : hairMinY + SHORT_GUARD_FRACTION * (hairMaxY - hairMinY);
  const guardY = Math.max(briefGuard, headTopY - SCALP_TOP_MARGIN_M);
  const cells = new Map<number, number[]>();
  const keyOf = (ix: number, iy: number, iz: number): number =>
    Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791);
  const cell = (value: number): number => Math.floor(value / SCALP_CELL_M);
  for (let h = 0; h < hairCount; h++) {
    const key = keyOf(
      cell(hairPositions[h * 3]!),
      cell(hairPositions[h * 3 + 1]!),
      cell(hairPositions[h * 3 + 2]!),
    );
    const bucket = cells.get(key);
    if (bucket) bucket.push(h);
    else cells.set(key, [h]);
  }
  const reach = SCALP_NEAR_M + SCALP_FADE_M;
  const reachSq = reach * reach;
  for (let b = 0; b < bodyCount; b++) {
    const x = bodyPositions[b * 3]!;
    const y = bodyPositions[b * 3 + 1]!;
    const z = bodyPositions[b * 3 + 2]!;
    if (y <= guardY) continue;
    let bestSq = reachSq;
    for (let ix = cell(x - reach); ix <= cell(x + reach); ix++) {
      for (let iy = cell(y - reach); iy <= cell(y + reach); iy++) {
        for (let iz = cell(z - reach); iz <= cell(z + reach); iz++) {
          const bucket = cells.get(keyOf(ix, iy, iz));
          if (!bucket) continue;
          for (const h of bucket) {
            const dx = x - hairPositions[h * 3]!;
            const dy = y - hairPositions[h * 3 + 1]!;
            const dz = z - hairPositions[h * 3 + 2]!;
            const distSq = dx * dx + dy * dy + dz * dz;
            if (distSq < bestSq) bestSq = distSq;
          }
        }
      }
    }
    if (bestSq >= reachSq) continue;
    const distance = Math.sqrt(bestSq);
    weights[b] = distance <= SCALP_NEAR_M ? 1 : (reach - distance) / SCALP_FADE_M;
  }
  return weights;
}
const scalpCache = new Map<string, Float32Array>();
/** Cached wrapper: one mask per (variant id, hair style); null when no tint applies. */
export function scalpWeightsFor(
  variantId: number,
  style: string | null | undefined,
  bodyPositions: Float32Array | null,
  hairPositions: Float32Array | null,
): Float32Array | null {
  if (!bodyPositions || !style || HAIR_DISABLES_SCALP.has(style)) return null;
  const key = `${variantId}:${style}`;
  const cached = scalpCache.get(key);
  if (cached) return cached;
  const weights = computeScalpWeights(bodyPositions, hairPositions ?? new Float32Array(0), {
    style,
  });
  scalpCache.set(key, weights);
  return weights;
}
export const scalpCacheSize = (): number => scalpCache.size;
/** Clears the module cache (tests only). */
export const clearScalpCache = (): void => scalpCache.clear();
const POSITION_KIND = 'position';
export interface ScalpMeshSource {
  metadata?: unknown;
  getVerticesData(kind: string): Float32Array | number[] | null | undefined;
}
/** Finds the skin mesh and active hair mesh by metadata and returns cached weights. */
export function scalpWeightsForMeshes(
  variantId: number,
  style: string | null | undefined,
  meshes: readonly ScalpMeshSource[],
): Float32Array | null {
  if (!style || HAIR_DISABLES_SCALP.has(style)) return null;
  let skin: Float32Array | number[] | null | undefined = null;
  let hair: Float32Array | number[] | null | undefined = null;
  for (const mesh of meshes) {
    const meta = mesh.metadata as { peopleRole?: string; peopleStyle?: string } | null | undefined;
    if (meta?.peopleRole === 'skin') skin = mesh.getVerticesData(POSITION_KIND);
    else if (meta?.peopleRole === 'hair' && meta.peopleStyle === style)
      hair = mesh.getVerticesData(POSITION_KIND);
  }
  const body = skin instanceof Float32Array ? skin : null;
  const hairPositions = hair instanceof Float32Array ? hair : null;
  return scalpWeightsFor(variantId, style, body, hairPositions);
}
/** Writes mix(skin, hair * darken, weight) per vertex; alpha is 1. */
export function fillScalpColors(
  colors: Float32Array,
  skin: { r: number; g: number; b: number },
  hair: { r: number; g: number; b: number },
  weights: Float32Array,
  darken: number,
): void {
  for (let i = 0, v = 0; v < weights.length && i + 3 < colors.length; i += 4, v++) {
    // Saturate the soft mask so scalp reads as dark hair, not brown skin.
    const w = Math.min(1, weights[v]! * SCALP_WEIGHT_GAIN);
    colors[i] = skin.r + (hair.r * darken - skin.r) * w;
    colors[i + 1] = skin.g + (hair.g * darken - skin.g) * w;
    colors[i + 2] = skin.b + (hair.b * darken - skin.b) * w;
    colors[i + 3] = 1;
  }
}
