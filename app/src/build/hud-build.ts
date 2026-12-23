// City-builder shell: the ribbon of numbers on top and the category bar with its sub-panel at the
// bottom. Styles are the `.bell-build*` selectors of `hud-bars.css`.
import { buildIcon } from './hud-icons';
import { CATEGORIES, categoryById, type CategoryId } from './categories';
import type { Tool } from './editor-types';
import { formatCount, formatKm } from './stats';
import type { EditHudHandlers, EditHudModel } from './hud-types';
import { button, el } from './hud-widgets';

export interface BuildShell {
  /** The numbers for the top row. */
  ribbon: HTMLElement;
  /** Nodes to put on the page: sub-panel, bar. */
  nodes: HTMLElement[];
  render(model: EditHudModel): void;
}

const SAVED_TEXT = '✓ Збережено';
const NOTHING_TEXT = '✓ Змін нема';
const UNSAVED_TEXT = '● Незбережені зміни';

export function createBuildShell(handlers: EditHudHandlers): BuildShell {
  // --- ribbon (top) ---
  const ribbon = el('header', 'bell-build-stats');
  const stat = (name: string): HTMLElement => {
    const node = el('span', 'bell-build-stat');
    node.dataset.stat = name;
    ribbon.append(node);
    return node;
  };
  const buildings = stat('buildings');
  const roads = stat('roads');
  const changes = stat('changes');
  const saveState = stat('save');

  // --- sub-panel and category bar (bottom) ---
  const sub = el('div', 'bell-build-sub');
  sub.hidden = true;
  const bar = el('nav', 'bell-build-bar');
  bar.setAttribute('aria-label', 'Категорії');
  const categoryButtons = new Map<CategoryId, HTMLButtonElement>();
  for (const category of CATEGORIES) {
    const node = button(
      '',
      () => handlers.setCategory(category.id),
      category.key + ' · ' + category.label,
    );
    node.setAttribute('aria-label', category.label);
    node.setAttribute('aria-keyshortcuts', category.key);
    node.append(
      buildIcon(category.id),
      el('span', '', category.label),
      el('kbd', '', category.key),
    );
    node.className = 'bell-build-cat';
    node.dataset.category = category.id;
    categoryButtons.set(category.id, node);
    bar.append(node);
  }

  let subKey = '';
  const renderSub = (category: CategoryId, tool: Tool): void => {
    const tools = categoryById(category)?.tools ?? [];
    const key = `${category}:${tool}`;
    if (key === subKey) return;
    subKey = key;
    sub.hidden = tools.length < 2;
    sub.replaceChildren(
      ...tools.map(t => {
        const node = button(t.label, () => handlers.setTool(t.id));
        node.className = 'bell-build-tool';
        node.dataset.tool = t.id;
        node.setAttribute('aria-pressed', t.id === tool ? 'true' : 'false');
        return node;
      }),
    );
  };

  let lastStats = '';
  return {
    ribbon,
    nodes: [sub, bar],
    render(model) {
      for (const [id, node] of categoryButtons)
        node.setAttribute('aria-pressed', id === model.category ? 'true' : 'false');
      renderSub(model.category, model.tool);
      bar.inert = sub.inert = model.saveReview !== null || !!model.problem;
      // The ribbon is touched only when a number changed: it does not follow the frame rate.
      const unsaved = model.unsaved;
      const key = `${model.stats.buildings}|${model.stats.roadsKm}|${model.stats.changes}|${unsaved}`;
      if (key === lastStats) return;
      lastStats = key;
      buildings.textContent = `Будинків ${formatCount(model.stats.buildings)}`;
      roads.textContent = `Доріг ${formatKm(model.stats.roadsKm)} км`;
      changes.textContent = `Змін у сесії ${formatCount(model.stats.changes)}`;
      saveState.textContent = unsaved
        ? UNSAVED_TEXT
        : model.stats.changes > 0
          ? SAVED_TEXT
          : NOTHING_TEXT;
      saveState.classList.toggle('bell-build-stat--dirty', unsaved);
    },
  };
}
