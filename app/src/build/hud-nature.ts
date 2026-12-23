import { el, button, slider } from './hud-widgets';
import { TREES, treeSwatch } from './palette';
import { MAX_RADIUS, MIN_RADIUS } from './tools/nature-tool';
import type { EditHudHandlers, EditHudModel } from './hud-types';
import { formatCount } from './stats';

export function createNaturePanel(h: EditHudHandlers) {
  const root = el('section', 'bell-props bell-plan bell-nature');
  root.hidden = true;
  root.setAttribute('aria-label', 'Озеленення');
  const head = el('div', 'bell-plan__heading');
  const title = el('h1', '');
  const badge = el('span', 'bell-plan__badge');
  head.append(title, badge);
  const metrics = el('div', 'bell-plan__metrics');
  const amount = el('strong', '');
  const detail = el('span', '');
  metrics.append(amount, detail);
  const controls = el('details', 'bell-plan__options');
  const wide = window.matchMedia('(min-width: 901px) and (min-height: 641px)');
  const resize = () => {
    controls.open = wide.matches;
  };
  resize();
  wide.addEventListener('change', resize);
  const summary = el('summary', '');
  const fields = el('fieldset', '');
  const choice = el('label', 'bell-plan__field');
  const species = el('select', '');
  for (const item of TREES) species.append(new Option(item.label, item.name));
  species.addEventListener('change', () => {
    h.setOption('tree', species.value);
    species.blur();
  });
  choice.append(el('span', '', 'Порода'), species);
  const radius = slider(
    'Радіус',
    MIN_RADIUS,
    MAX_RADIUS,
    1,
    radius => h.planAction({ type: 'brush', radius }),
    { format: n => n + ' м' },
  );
  const density = slider('Густота', 10, 400, 1, perHa => h.planAction({ type: 'brush', perHa }), {
    format: n => n + ' / га',
  });
  fields.append(choice, radius.root, density.root);
  controls.append(summary, fields);
  const hint = el('p', 'bell-plan__note');
  const warning = el('p', 'bell-plan__warning');
  warning.setAttribute('role', 'status');
  const actions = el('div', 'bell-plan__row bell-plan__actions');
  const back = button('↶', () => h.planAction({ type: 'back' }), 'Прибрати останню вершину');
  back.setAttribute('aria-label', 'Прибрати останню вершину');
  const finish = button('Завершити', () => h.planAction({ type: 'finish' }), 'Enter');
  const cancel = button('Скасувати', () => h.planAction({ type: 'cancel' }), 'Esc');
  finish.className = 'bell-plan__primary';
  actions.append(back, finish, cancel);
  root.append(head, metrics, controls, hint, warning, actions);
  return {
    root,
    dispose() {
      wide.removeEventListener('change', resize);
      root.remove();
    },
    render(m: EditHudModel) {
      const p = m.plan;
      root.hidden = p?.tool !== 'nature' || m.saveReview !== null;
      if (p?.tool !== 'nature' || root.hidden) return;
      const brush = p.mode === 'brush';
      title.textContent = brush ? 'Пензель дерев' : 'Вирубка';
      badge.textContent = brush ? (treeSwatch(p.kind)?.label ?? p.kind) : 'Полігон';
      amount.textContent = brush
        ? '≈ ' + formatCount(p.count) + ' дерев'
        : formatCount(p.area) + ' м²';
      detail.textContent = brush
        ? p.points
          ? 'Кіл · ' + p.points
          : formatCount(p.area) + ' м²'
        : 'Вершин · ' + p.points;
      controls.hidden = !brush;
      fields.disabled = !p.visible || p.points > 0;
      species.value = p.kind;
      radius.set(p.radius);
      density.set(p.perHa);
      summary.textContent = 'Радіус ' + p.radius + ' м · ' + p.perHa + ' / га';
      hint.textContent = !p.visible
        ? 'Увімкніть шар «Дерева».'
        : brush
          ? 'Клікніть або проведіть пензлем. Під час запікання дерева на перешкодах зникнуть.'
          : 'Замкніть контур. Вирубка прибере згенеровані дерева й збереже ваші посадки.';
      warning.hidden = !p.warning || m.notice === p.warning;
      warning.textContent = p.warning ?? '';
      actions.hidden = !p.points || !p.visible;
      finish.hidden = back.hidden = brush;
      finish.disabled = p.points < 3;
    },
  };
}
