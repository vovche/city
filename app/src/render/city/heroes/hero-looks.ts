// Landmark models older than the kit name their paint freely and have no texture coordinates. Here
// they get kit names `<surface>__<rrggbb>` and coordinates in metres, so that the pages paint them
// with the same scanned surfaces as everything else. Pure, runs in the worker.
import type { PageLook } from '../page-format';
import type { SourcePart } from '../page-source';
import { bodyBoxes, connectedBodies } from './connected';
import { KIT_NAME, hexOf } from './kit-name';

/** First match wins. */
const SURFACES: readonly (readonly [RegExp, string])[] = [
  [/glass/, 'glass'],
  [/curtain|tulle|interior|blind|plant|pot$|letters|lambrequin|meander|pvc|_m_|mortar/, 'plain'],
  [/roof_red|^roof_brown|roof_dark/, 'roof_seam'],
  [/^roof$|cap$/, 'roof_metal_tile'],
  [/roof/, 'roof_felt'],
  [/brick/, 'brick_painted'],
  [/silicate/, 'brick_silicate'],
  [/siding/, 'metal_profiled'],
  [/turquoise/, 'wood_siding'],
  [/granite|plinth|stone/, 'stone_plinth'],
  [/^(concrete|balcony_panel|seam|patch)$|band/, 'panel_concrete'],
  [/step|lobby_floor/, 'concrete_ground'],
  [/wood|oak|timber|door_brown/, 'wood_planks'],
  [
    /metal|rail|galv|alu|vent|ac_|grille|flashing|gas|cam|canopy|louvre|dome|zinc|sill|brass/,
    'metal_painted',
  ],
  [/panel/, 'wood_planks'],
];
const PLAIN = 'plaster_smooth';

/** Kit name of an old material; its colour stays. */
export function kitName({ name, colour }: Pick<PageLook, 'name' | 'colour'>): string {
  if (KIT_NAME.test(name)) return name;
  const bare = name.replace(/^(panel9|school\d?|lyceum)_/, '');
  const surface = SURFACES.find(([names]) => names.test(bare))?.[1] ?? PLAIN;
  return `${surface}__${hexOf(colour)}`;
}

/** Metres along the face and down it, as the kit writes them; flat faces are laid on the ground. */
export function metreUvs({ positions: p, normals: n }: SourcePart): Float32Array {
  const uv = new Float32Array((p.length / 3) * 2);
  for (let v = 0, o = 0; v < p.length; v += 3, o += 2) {
    const across = Math.hypot(n[v]!, n[v + 2]!);
    if (Math.abs(n[v + 1]!) > 0.75 || across < 1e-4) {
      uv[o] = p[v]!;
      uv[o + 1] = p[v + 2]!;
    } else {
      uv[o] = (p[v]! * n[v + 2]! - p[v + 2]! * n[v]!) / across;
      uv[o + 1] = -p[v + 1]!;
    }
  }
  return uv;
}

/** Glass of the kit: u = number of the window + 0..1 across it, v = 0 at the top, 1 at the bottom. */
export function paneUvs(part: SourcePart): Float32Array {
  const { positions, indices } = part;
  const uv = metreUvs(part);
  const bodies = connectedBodies(positions, indices);
  const boxes = bodyBoxes(bodies, positions, indices);
  const spans = new Float32Array(bodies.count * 2);
  for (let b = 0; b < bodies.count; b++) spans.set([Infinity, -Infinity], b * 2);
  bodies.of.forEach((body, t) => {
    for (let k = 0; k < 3; k++) {
      const u = uv[indices[t * 3 + k]! * 2]!;
      spans[body * 2] = Math.min(spans[body * 2]!, u);
      spans[body * 2 + 1] = Math.max(spans[body * 2 + 1]!, u);
    }
  });
  const done = new Uint8Array(uv.length / 2);
  bodies.of.forEach((body, t) => {
    const from = spans[body * 2]!;
    const wide = Math.max(spans[body * 2 + 1]! - from, 1e-3);
    const top = boxes[body * 6 + 4]!;
    const high = Math.max(top - boxes[body * 6 + 1]!, 1e-3);
    for (let k = 0; k < 3; k++) {
      const v = indices[t * 3 + k]!;
      if (done[v]) continue;
      done[v] = 1;
      uv[v * 2] = (body % 4096) + (uv[v * 2]! - from) / wide;
      uv[v * 2 + 1] = (top - positions[v * 3 + 1]!) / high;
    }
  });
  return uv;
}
