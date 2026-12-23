// Plain-language description of the complete session shown before the file download.
import type { FootprintEdit } from './geometry';
import { fenceSwatch, roofSwatch, treeSwatch, wallSwatch } from './palette';
import { roadLabel, SURFACES, ZONE_KINDS, PRIVATE_DEFAULTS, type FenceMix } from './plan';
import { polygonArea } from './polygon';
import { polylineLengthM } from './stats';
import type { EditSession } from './session';

const DEG = 180 / Math.PI;
const metres = (value: number): string => `${Math.round(value * 10) / 10} м`;

/** Builder projects have one to twelve storeys. */
export const storeyLabel = (n: number) =>
  n === 1 ? '1 поверх' : `${n} ${n < 5 ? 'поверхи' : 'поверхів'}`;

const fenceMix = (weights: FenceMix) =>
  Object.entries(weights)
    .map(([key, n]) => `${fenceSwatch(key)?.label} ×${n}`)
    .join(', ');

/** Change of one base building, in words; empty when nothing changed. */
export function describeBuilding(
  edit: Partial<FootprintEdit> & { id: string },
  address: string | null,
  base?: { length: number; width: number },
): string {
  const who = address ? `${edit.id} · ${address}` : edit.id;
  if (edit.remove === true) return `${who} — видалити`;
  const parts: string[] = [];
  const dx = edit.dx ?? 0;
  const dz = edit.dz ?? 0;
  if (dx !== 0 || dz !== 0) {
    const side = [
      dx > 0.005 ? `схід ${metres(dx)}` : dx < -0.005 ? `захід ${metres(-dx)}` : '',
      dz > 0.005 ? `південь ${metres(dz)}` : dz < -0.005 ? `північ ${metres(-dz)}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    parts.push(`зсув ${side}`);
  }
  const yaw = edit.yaw ?? 0;
  if (yaw !== 0)
    parts.push(`поворот ${Math.round(Math.abs(yaw * DEG) * 10) / 10}°${yaw > 0 ? ' ←' : ' →'}`);
  const length = edit.length ?? 1;
  const width = edit.width ?? 1;
  if (length !== 1 || width !== 1) {
    const now = base ? ` (${metres(base.length * length)} × ${metres(base.width * width)})` : '';
    parts.push(`розмір ×${length} довжини, ×${width} ширини${now}`);
  }
  if (edit.wall) parts.push(`стіни: ${wallSwatch(edit.wall)?.label ?? edit.wall}`);
  if (edit.roof) parts.push(`дах: ${roofSwatch(edit.roof)?.label || edit.roof}`);
  return parts.length === 0 ? '' : `${who} — ${parts.join('; ')}`;
}

/** One line per thing the session adds or changes; an empty list means the file would be empty. */
export function describeSession(
  session: EditSession,
  addressOf: (id: string) => string | null = () => null,
  baseSizeOf: (id: string) => { length: number; width: number } | null = () => null,
): string[] {
  const lines = session.buildings
    .map(b => describeBuilding(b, addressOf(b.id), baseSizeOf(b.id) ?? undefined))
    .filter(line => line !== '');
  for (const a of session.added) {
    lines.push(
      `${a.id} · новий будинок ${metres(a.length)} × ${metres(a.width)}, ${storeyLabel(a.levels)}, стіни: ${wallSwatch(a.wall)?.label ?? 'типові'}, дах: ${roofSwatch(a.roof)?.label ?? 'типовий'} — (${Math.round(a.x)}, ${Math.round(a.z)})`,
    );
  }
  for (const f of session.fences) {
    let length = 0;
    for (let k = 1; k < f.pts.length; k++)
      length += Math.hypot(f.pts[k]![0] - f.pts[k - 1]![0], f.pts[k]![1] - f.pts[k - 1]![1]);
    lines.push(
      `${f.id} · паркан ${fenceSwatch(f.type)?.label ?? f.type}, ${metres(f.height)}, довжина ${metres(length)}, точок ${f.pts.length}`,
    );
  }
  for (const t of session.trees)
    lines.push(
      `${t.id} · дерево: ${treeSwatch(t.kind)?.label ?? t.kind} — (${Math.round(t.x)}, ${Math.round(t.z)})`,
    );
  for (const t of session.treeAreas ?? []) {
    const action =
      t.op === 'scatter'
        ? `розсадити дерева · ${treeSwatch(t.kind)?.label} · ${t.perHa}/га`
        : 'вирубка';
    lines.push(`${t.id} · ${action} · ${Math.round(polygonArea(t.poly))} м²`);
  }
  for (const r of session.roads ?? []) {
    const parts = [
      r.id,
      r.name,
      r.remove ? 'прибрати дорогу' : r.pts ? 'нова дорога' : 'змінити дорогу',
      r.kind && roadLabel(r.kind),
      r.surface && SURFACES[r.surface],
      r.pts && metres(polylineLengthM(r.pts)),
      r.fences && fenceMix(r.fences),
    ];
    lines.push(parts.filter(Boolean).join(' · '));
  }
  for (const z of session.zones ?? []) {
    const parts = [z.id, ZONE_KINDS[z.kind], Math.round(polygonArea(z.poly)) + ' м²'];
    if (z.kind === 'private') {
      parts.push(
        'крок ' + metres(z.plot ?? PRIVATE_DEFAULTS.plot),
        Math.round(100 * (z.gableShare ?? PRIVATE_DEFAULTS.gableShare)) + ' % двосхилих дахів',
      );
      if (z.fences) parts.push(fenceMix(z.fences));
    }
    lines.push(parts.join(' · '));
  }
  return lines;
}

/** True when the file would contain nothing (no change at all). */
export function isEmptySession(session: EditSession): boolean {
  return (
    session.buildings.length === 0 &&
    session.added.length === 0 &&
    session.fences.length === 0 &&
    session.trees.length === 0 &&
    !session.treeAreas?.length &&
    !session.roads?.length &&
    !session.zones?.length
  );
}
