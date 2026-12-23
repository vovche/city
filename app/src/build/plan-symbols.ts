// Map symbols drawn in real metres. A dark casing and pale centre marks keep
// the road legible over both the city ground and the blueprint's light paper.
import { strip, type Pt } from './geometry';
import { ROAD_WIDTH, ZONE_COLOUR, type ZoneKind } from './plan';
import { HIGHLIGHT, INK, PAPER, WARNING, type Ink } from './plan-ink';

export const ROAD_COLOUR: Readonly<Record<string, string>> = {
  primary: '#c97537',
  secondary: '#df9947',
  tertiary: '#de9460',
  residential: '#3180bb',
  unclassified: '#487dad',
  living_street: '#298da5',
  service: '#8b71cb',
  track: '#9a7253',
  footway: '#269876',
  pedestrian: '#27a088',
};

const MARK_LENGTH_M = 4;
const MARK_PERIOD_M = 8;
const MAX_MARKS = 5000;
function centre(ink: Ink, pts: readonly Pt[], width: number): void {
  let offset = 0,
    count = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!,
      b = pts[i]!;
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz);
    if (len < 0.001) continue;
    const at = (s: number): Pt => [a[0] + (dx * s) / len, a[1] + (dz * s) / len];
    for (let t = -offset; t < len; t += MARK_PERIOD_M) {
      if (++count > MAX_MARKS) return;
      if (t + MARK_LENGTH_M > 0)
        ink.line(at(Math.max(0, t)), at(Math.min(len, t + MARK_LENGTH_M)), width, PAPER, 0.96);
    }
    offset = (offset + len) % MARK_PERIOD_M;
  }
}

export function ribbon(
  ink: Ink,
  pts: readonly Pt[],
  kind: string,
  style: 'road' | 'selected' | 'hover' | 'draft' | 'remove',
  danger = false,
): void {
  if (pts.length < 2) return;
  const width = ROAD_WIDTH[kind] ?? 5;
  if (style === 'remove') {
    for (const p of strip(pts, width)) ink.demolition(p);
    return;
  }
  const selected = style === 'selected' || style === 'hover';
  const edge = danger ? WARNING : selected ? HIGHLIGHT : INK;
  const colour = danger
    ? '#e4463c'
    : style === 'draft'
      ? '#138f91'
      : (ROAD_COLOUR[kind] ?? '#418cc6');
  const casing = selected ? 1.4 : 0.65;
  ink.path(pts, width + casing, edge, 0.94);
  for (const p of pts) ink.dot(p, (width + casing) / 2, edge, 0.94);
  ink.path(pts, width - 0.4, colour, 0.96);
  for (const p of pts) ink.dot(p, (width - 0.4) / 2, colour, 0.96);
  centre(ink, pts, Math.min(0.42, width / 12));
}

export function parcel(
  ink: Ink,
  poly: readonly Pt[],
  kind: ZoneKind,
  style: 'zone' | 'selected' | 'draft' | 'moving' | 'invalid' | 'base',
): void {
  const invalid = style === 'invalid',
    active = style === 'selected' || style === 'draft' || style === 'moving';
  const colour = invalid ? WARNING : ZONE_COLOUR[kind];
  if (!invalid && poly.length > 2) {
    ink.fill(poly, colour, style === 'base' ? 0.1 : active ? 0.42 : 0.33);
    // Show solid fill and handles during a drag. Hatching changes its vertex count
    // at every scanline and would force a new vertex and index buffer each time.
    if (style !== 'moving') ink.shade(poly, colour, style === 'base' ? 0.38 : 0.8);
  }
  if (active) ink.path(poly, 1.32, PAPER, 0.95, true);
  ink.path(poly, active || invalid ? 0.84 : 0.5, colour, 1, true);
}
