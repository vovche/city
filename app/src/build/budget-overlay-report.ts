// Texts of the «Бюджет» widget for one heat map and the aimed tile. Pure (no DOM, no Babylon),
// so the numbers and wording are unit-tested; budget-overlay-widget.ts only places them.
import type { BudgetLevel, TileBudgetCell, TileBudgetHeatmap } from './tile-budget';
import { NEAR_LIMIT_SHARE } from './tile-budget';

const KB = 1000;
const MB = 1000 * 1000;
const MINUS = '\u2212';

export const LEVEL_LABEL: Readonly<Record<BudgetLevel, string>> = {
  ok: 'У межах',
  near: 'Близько до межі',
  over: 'Понад ліміт',
};
/** A glyph next to every colour: the level never depends on hue alone. */
export const LEVEL_MARK: Readonly<Record<BudgetLevel, string>> = { ok: '✓', near: '!', over: '✕' };

const NEAR_PERCENT = Math.round(NEAR_LIMIT_SHARE * 100);
export const LEGEND: readonly { level: BudgetLevel; mark: string; text: string }[] = [
  { level: 'ok', mark: LEVEL_MARK.ok, text: `до ${NEAR_PERCENT} %` },
  { level: 'near', mark: LEVEL_MARK.near, text: `${NEAR_PERCENT}–100 %` },
  { level: 'over', mark: LEVEL_MARK.over, text: 'понад ліміт' },
];

export interface BudgetRow {
  key: 'triangles' | 'bytes' | 'meshes';
  label: string;
  /** projected value */
  value: string;
  /** "з 102 000" or "ліміту немає" */
  limit: string;
  /** "84 %" of the limit, null without a limit */
  share: string | null;
  /** "+1 240" unbaked session change, null when zero */
  delta: string | null;
  level: BudgetLevel | null;
}

export interface BudgetTileReport {
  id: string;
  title: string;
  level: BudgetLevel;
  levelText: string;
  /** worst share, e.g. "84 %" */
  percent: string;
  /** worst share for the meter, 0…∞ */
  worst: number;
  approximate: boolean;
  rows: BudgetRow[];
  notes: string[];
}

export interface BudgetReport {
  status: 'ready' | 'stale' | 'missing';
  /** short badge, e.g. "97/100" */
  badge: string;
  /** stale/missing explanation, or the hint when no tile is aimed */
  message: string;
  /** "Ліміти low (орієнтовні): 102 000 трикутників · 2,55 МБ на тайл" */
  limits: string;
  tile: BudgetTileReport | null;
}

export function formatInt(v: number): string {
  return Math.round(v).toLocaleString('uk-UA');
}

export function formatBytes(v: number): string {
  const a = Math.abs(v);
  if (a >= MB)
    return (
      (v / MB).toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
      ' МБ'
    );
  if (a >= KB) return formatInt(v / KB) + ' КБ';
  return formatInt(v) + ' Б';
}

function signed(v: number, format: (v: number) => string): string | null {
  if (Math.round(v) === 0) return null;
  return (v > 0 ? '+' : MINUS) + format(Math.abs(v));
}

/** Share as "84 %": never shows 100 % for an over tile, nor over 100 % for a passing one. */
export function formatShare(share: number, over: boolean): string {
  const p = Math.round(share * 100);
  return `${over ? Math.max(101, p) : Math.min(100, p)} %`;
}

const levelOf = (share: number): BudgetLevel =>
  share > 1 ? 'over' : share >= NEAR_LIMIT_SHARE ? 'near' : 'ok';

function tileReport(
  heat: TileBudgetHeatmap & { ok: true },
  cell: TileBudgetCell,
): BudgetTileReport {
  const { limits } = heat;
  const { projected, delta, usage } = cell;
  const privateDelta =
    delta.private.triangles !== 0 || delta.private.bytes !== 0 || delta.private.meshes !== 0;
  const approximate =
    privateDelta || delta.triangles !== 0 || delta.bytes !== 0 || delta.meshes !== 0;
  const rows: BudgetRow[] = [
    {
      key: 'triangles',
      label: 'Трикутники',
      value: formatInt(projected.triangles),
      limit: 'з ' + formatInt(limits.triangles),
      share: formatShare(usage.triangles, projected.triangles > limits.triangles),
      delta: signed(delta.triangles + delta.private.triangles, formatInt),
      level: levelOf(usage.triangles),
    },
    {
      key: 'bytes',
      label: 'Байти',
      value: formatBytes(projected.bytes),
      limit: 'з ' + formatBytes(limits.bytes),
      share: formatShare(usage.bytes, projected.bytes > limits.bytes),
      delta: signed(delta.bytes + delta.private.bytes, formatBytes),
      level: levelOf(usage.bytes),
    },
    {
      key: 'meshes',
      label: 'Меші',
      value: formatInt(projected.meshes),
      limit: 'ліміту немає',
      share: null,
      delta: signed(delta.meshes + delta.private.meshes, formatInt),
      level: null,
    },
  ];
  const notes: string[] = [];
  if (approximate) notes.push('Оцінка змін до запікання. Точні дані дасть збірка.');
  if (privateDelta) notes.push('Приватна забудова — груба оцінка');
  if (delta.instancedTrees)
    notes.push(`Дерева ${signed(delta.instancedTrees, formatInt)} — поза бюджетом тайла`);
  return {
    id: cell.id,
    title: `Тайл ${cell.id}`,
    level: usage.level,
    levelText:
      approximate && usage.level === 'over' ? 'Ризик перевищення' : LEVEL_LABEL[usage.level],
    percent: formatShare(usage.worst, usage.level === 'over'),
    worst: usage.worst,
    approximate,
    rows,
    notes,
  };
}

export function budgetReport(
  heat: TileBudgetHeatmap | null,
  cell: TileBudgetCell | null,
): BudgetReport {
  if (!heat)
    return {
      status: 'missing',
      badge: '—',
      message: 'Немає даних бюджету',
      limits: '',
      tile: null,
    };
  if (!heat.ok)
    return {
      status: heat.reason === 'missing' ? 'missing' : 'stale',
      badge: heat.reason === 'missing' ? '—' : 'застарів',
      message: heat.message,
      limits: '',
      tile: null,
    };
  const { limits } = heat;
  const estimated = limits.estimated ? ' (орієнтовні)' : '';
  const unresolved = heat.unresolved.length;
  // A cell of an older heat map still names its tile: show today's numbers for it.
  const fresh = cell && (heat.tiles.includes(cell) ? cell : heat.tiles.find(t => t.id === cell.id));
  const tile = fresh ? tileReport(heat, fresh) : null;
  if (tile && unresolved) tile.notes.push(`Без ціни: ${formatInt(unresolved)} змін`);
  return {
    status: 'ready',
    badge: `${heat.inBudget}/${heat.tiles.length}`,
    message: tile ? '' : 'Наведіть приціл на тайл міста',
    limits:
      `Ліміти ${limits.tier}${estimated}: ${formatInt(limits.triangles)} трикутників · ` +
      `${formatBytes(limits.bytes)} на тайл`,
    tile,
  };
}
