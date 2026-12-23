// Compact «Бюджет» card for the editor panel: legend, totals, the aimed tile's numbers and the
// stale-package warning. It lives in a container the editor gives it (no own positioning) and
// builds its DOM once; updates only rewrite text and a few attributes.
import type { CityViewMode } from '../render/city-view';
import { DEFAULT_CITY_VIEW_MODE } from '../render/city-view';
import { BUDGET_LEVELS, budgetPalette, readableText } from './budget-overlay-palette';
import { budgetReport, LEGEND, LEVEL_MARK, type BudgetReport } from './budget-overlay-report';
import type { TileBudgetCell, TileBudgetHeatmap } from './tile-budget';
import { NEAR_LIMIT_SHARE } from './tile-budget';
import './budget-overlay.css';

/** The meter spans 0…METER_MAX of the limit, so an over tile still shows how far over. */
export const METER_MAX = 1.25;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: HTMLElement,
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  parent?.append(node);
  return node;
}

interface RowNodes {
  value: HTMLElement;
  limit: HTMLElement;
  share: HTMLElement;
  delta: HTMLElement;
  row: HTMLElement;
}

export class BudgetOverlayWidget {
  readonly root: HTMLElement;
  private heat: TileBudgetHeatmap | null = null;
  private cell: TileBudgetCell | null = null;
  private last?: BudgetReport;
  private readonly badge: HTMLElement;
  private readonly alert: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly tile: HTMLElement;
  private readonly tileTitle: HTMLElement;
  private readonly chip: HTMLElement;
  private readonly percent: HTMLElement;
  private readonly meter: HTMLElement;
  private readonly rows: Record<string, RowNodes> = {};
  private readonly notes: HTMLElement;
  private readonly limits: HTMLElement;

  constructor(container: HTMLElement, options: { palette?: CityViewMode } = {}) {
    const root = el('section', 'bell-budget');
    root.setAttribute('aria-label', 'Бюджет тайлів');
    const head = el('header', 'bell-budget__head', root);
    el('h2', 'bell-budget__title', head, 'Бюджет тайлів');
    this.badge = el('span', 'bell-budget__badge', head);
    this.badge.title = 'Тайлів у бюджеті';

    const legend = el('ul', 'bell-budget__legend', root);
    legend.setAttribute('aria-label', 'Легенда');
    for (const item of LEGEND) {
      const li = el('li', 'bell-budget__key', legend);
      const swatch = el('span', 'bell-budget__swatch', li, item.mark);
      swatch.dataset.level = item.level;
      swatch.setAttribute('aria-hidden', 'true');
      el('span', '', li, item.text);
    }

    this.alert = el('p', 'bell-budget__alert', root);
    this.alert.setAttribute('role', 'status');
    this.hint = el('p', 'bell-budget__hint', root);

    this.tile = el('div', 'bell-budget__tile', root);
    const tileHead = el('div', 'bell-budget__tilehead', this.tile);
    this.tileTitle = el('span', 'bell-budget__id', tileHead);
    this.chip = el('span', 'bell-budget__chip', tileHead);
    this.percent = el('strong', 'bell-budget__percent', tileHead);
    const meter = el('div', 'bell-budget__meter', this.tile);
    meter.setAttribute('aria-hidden', 'true');
    meter.style.setProperty('--near', `${(NEAR_LIMIT_SHARE / METER_MAX) * 100}%`);
    meter.style.setProperty('--limit', `${(1 / METER_MAX) * 100}%`);
    this.meter = el('span', 'bell-budget__fill', meter);
    const list = el('dl', 'bell-budget__rows', this.tile);
    for (const key of ['triangles', 'bytes', 'meshes']) {
      const row = el('div', 'bell-budget__row', list);
      const dt = el('dt', '', row);
      dt.dataset.key = key;
      const dd = el('dd', '', row);
      const value = el('span', 'bell-budget__value', dd);
      const share = el('span', 'bell-budget__share', dd);
      const limit = el('span', 'bell-budget__limit', dd);
      const delta = el('span', 'bell-budget__delta', dd);
      this.rows[key] = { row, value, limit, share, delta };
    }
    this.notes = el('ul', 'bell-budget__notes', this.tile);
    this.limits = el('p', 'bell-budget__limits', root);

    this.root = root;
    this.setPalette(options.palette ?? DEFAULT_CITY_VIEW_MODE);
    this.render();
    container.append(root);
  }

  setData(heat: TileBudgetHeatmap | null): void {
    if (heat === this.heat) return;
    this.heat = heat;
    this.render();
  }

  /** The aimed tile, e.g. from BudgetOverlay.onHover. */
  setCell(cell: TileBudgetCell | null): void {
    if (cell === this.cell) return;
    this.cell = cell;
    this.render();
  }

  setPalette(mode: CityViewMode): void {
    const palette = budgetPalette(mode);
    this.root.dataset.palette = mode;
    for (const level of BUDGET_LEVELS) {
      const colour = palette.level[level];
      this.root.style.setProperty(`--budget-${level}`, colour);
      this.root.style.setProperty(`--budget-${level}-text`, readableText(colour));
    }
    this.root.style.setProperty('--budget-hatch', palette.hatch);
  }

  /** The report the card shows now (for tests and the HUD's `__bell.build`). */
  get report(): BudgetReport {
    return this.last ?? budgetReport(this.heat, this.cell);
  }

  dispose(): void {
    this.root.remove();
    this.heat = this.cell = null;
  }

  private render(): void {
    const report = budgetReport(this.heat, this.cell);
    this.last = report;
    const ready = report.status === 'ready';
    this.root.dataset.state = report.status;
    this.badge.textContent = report.badge;
    this.alert.hidden = ready;
    this.alert.textContent = ready ? '' : report.message;
    this.hint.hidden = !ready || !!report.tile;
    this.hint.textContent = ready && !report.tile ? report.message : '';
    this.limits.hidden = !report.limits;
    this.limits.textContent = report.limits;

    const tile = report.tile;
    this.tile.hidden = !tile;
    if (!tile) return;
    this.tile.dataset.level = tile.level;
    this.tileTitle.textContent = tile.title;
    this.chip.dataset.level = tile.level;
    this.chip.textContent = `${LEVEL_MARK[tile.level]} ${tile.levelText}`;
    this.percent.textContent = (tile.approximate ? '≈ ' : '') + tile.percent;
    const width = Math.min(1, tile.worst / METER_MAX) * 100;
    this.meter.style.width = `${width}%`;
    this.meter.dataset.level = tile.level;
    for (const r of tile.rows) {
      const nodes = this.rows[r.key]!;
      (nodes.row.firstChild as HTMLElement).textContent = r.label;
      nodes.row.dataset.level = r.level ?? 'none';
      nodes.value.textContent = r.value;
      nodes.share.textContent = r.share ?? '';
      nodes.share.hidden = !r.share;
      nodes.limit.textContent = r.limit;
      nodes.delta.textContent = r.delta ?? '';
      nodes.delta.hidden = !r.delta;
    }
    this.notes.replaceChildren(
      ...tile.notes.map(text => el('li', 'bell-budget__note', undefined, text)),
    );
    this.notes.hidden = !tile.notes.length;
  }
}
