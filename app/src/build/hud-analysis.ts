// Optional inspection switches in the existing layers panel. No document-level listeners.
import { BudgetOverlayWidget } from './budget-overlay-widget';
import type { TileBudgetHeatmap, TileBudgetCell } from './tile-budget';
import { button, el } from './hud-widgets';
import './hud-analysis.css';

export type AnalysisId = 'budget' | 'issues' | 'traffic';
interface AnalysisActions {
  toggle(id: AnalysisId, on: boolean): void;
  locate(cell: TileBudgetCell): void;
}

export class AnalysisPanel {
  readonly card: BudgetOverlayWidget;
  private readonly controls = new Map<AnalysisId, HTMLButtonElement>();
  private readonly details = el('div', 'bell-analysis__details');
  private readonly traffic = el('p', 'bell-analysis__hint');
  private readonly problems = el('p', 'bell-analysis__hint');
  private readonly locate: HTMLButtonElement;
  private heavy: TileBudgetCell[] = [];
  private next = 0;

  constructor(
    private readonly host: HTMLElement,
    actions: AnalysisActions,
  ) {
    const controls = el('div', 'bell-analysis__buttons');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Аналіз плану');
    const option = (id: AnalysisId, label: string, hint: string) => {
      const node = button(
        label,
        () => {
          actions.toggle(id, node.getAttribute('aria-pressed') !== 'true');
          // Keep the first numbers within the scrollable dock on a short screen.
          if (node.getAttribute('aria-pressed') === 'true')
            controls.scrollIntoView({ block: 'nearest' });
        },
        hint,
      );
      node.dataset.analysis = id;
      node.setAttribute('aria-pressed', 'false');
      this.controls.set(id, node);
      controls.append(node);
    };
    option('budget', 'Бюджет', 'Розмір і складність тайла в центрі екрана');
    option('issues', 'Проблеми', 'Позначки проблем на плані');
    option('traffic', 'Трафік', 'Переглянути рух на наявних і нових вулицях');
    this.traffic.hidden = this.problems.hidden = this.details.hidden = true;
    this.card = new BudgetOverlayWidget(this.details);
    this.locate = button(
      '',
      () => {
        const cell = this.heavy[this.next];
        if (!cell) return;
        this.next = (this.next + 1) % this.heavy.length;
        actions.locate(cell);
        this.locationLabel();
      },
      'Центрувати камеру на тайлі, що використав щонайменше 80 % бюджету',
    );
    this.locate.className = 'bell-analysis__locate';
    this.details.append(this.locate);
    host.append(controls, this.problems, this.traffic, this.details);
    host.hidden = false;
  }

  setEnabled(id: AnalysisId, on: boolean): void {
    this.controls.get(id)?.setAttribute('aria-pressed', String(on));
    const section = {
      budget: this.details,
      issues: this.problems,
      traffic: this.traffic,
    }[id];
    section.hidden = !on;
  }

  setData(heat: TileBudgetHeatmap): void {
    this.card.setData(heat);
    this.heavy = heat.ok
      ? heat.tiles.filter(t => t.usage.level !== 'ok').sort((a, b) => b.usage.worst - a.usage.worst)
      : [];
    this.next = 0;
    this.locationLabel();
  }

  private locationLabel(): void {
    const cell = this.heavy[this.next];
    this.locate.hidden = !cell;
    if (cell)
      this.locate.textContent =
        'До тайла ' + cell.id + ' · ' + Math.round(cell.usage.worst * 100) + ' % →';
  }

  setTraffic(count: number): void {
    const label =
      'Авто поблизу · ' +
      count +
      '. Жовті — на змінених вулицях, червоні — на ізольованих або після розвороту.';
    if (this.traffic.textContent !== label) this.traffic.textContent = label;
  }
  setIssues(count: number, markers: number): void {
    this.problems.textContent = !count
      ? 'У змінах немає проблем'
      : markers
        ? 'Позначок · ' + markers + '. Виберіть позначку, щоб наблизити карту.'
        : 'Проблеми без координат є у списку';
  }
  dispose(): void {
    this.card.dispose();
    this.controls.clear();
    this.host.replaceChildren();
    this.host.hidden = true;
  }
}
