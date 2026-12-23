// Right-side planning panel. Buttons remain usable without a keyboard, including
// starting a line directly at an existing road junction and finishing a polygon.
import { ROAD_WIDTH, ZONE_COLOUR, ZONE_KINDS, roadLabel, type ZoneKind } from './plan';
import { formatCount } from './stats';
import { button, el } from './hud-widgets';
import { roadControls } from './hud-road';
import { fenceControls } from './hud-plan-fences';
import { privateControls } from './hud-private';
import type { EditHudHandlers, EditHudModel } from './hud-types';
import type { ZonePanel, ZoneShape, RoadPanel } from './tools/plan-types';

function zoneControls(send: EditHudHandlers['planAction']) {
  const root = el('fieldset', 'bell-plan__zones');
  const shape = el('div', 'bell-plan__row bell-plan__choice');
  const shapes = (['rectangle', 'polygon'] as ZoneShape[]).map(s => {
    const node = button(s === 'rectangle' ? 'Прямокутник' : 'Полігон', () =>
      send({ type: 'shape', shape: s }),
    );
    node.dataset.shape = s;
    shape.append(node);
    return node;
  });
  const palette = el('div', 'bell-plan__palette');
  const kinds = (Object.keys(ZONE_KINDS) as ZoneKind[]).map(kind => {
    const node = button(ZONE_KINDS[kind], () => send({ type: 'zone', kind }));
    node.dataset.zone = kind;
    node.style.setProperty('--swatch', ZONE_COLOUR[kind]);
    palette.append(node);
    return node;
  });
  const homes = privateControls(send);
  root.append(shape, palette, homes.root);
  return {
    root,
    render(p: ZonePanel) {
      root.disabled = !p.visible || p.dragging;
      shape.hidden = p.selected;
      homes.render(p);
      for (const node of shapes) {
        node.disabled = p.points > 0;
        node.setAttribute('aria-pressed', String(node.dataset.shape === p.shape));
      }
      for (const node of kinds)
        node.setAttribute('aria-pressed', String(node.dataset.zone === p.kind));
    },
  };
}

function note(p: RoadPanel | ZonePanel): string {
  if (!p.visible) return p.tool === 'road' ? 'Увімкніть шар «Дороги».' : 'Увімкніть шар «Земля».';
  if (p.tool === 'road') {
    if (p.selected && p.ways > 1 && p.whole) return 'Правки застосуються до всіх відрізків вулиці.';
    if (p.selected) return 'Змініть параметри або виберіть іншу дорогу на карті.';
    if (!p.drawing) return 'Виберіть вулицю на карті або почніть лінію з вільного місця.';
    return p.points
      ? 'Кут 15° · Shift вільно · Enter або ПКМ завершити.'
      : 'Почніть лінію на карті. Вузли притягують у межах 6 м.';
  }
  if (p.selected) return 'Перетягніть вершину, щоб змінити межі.';
  if (p.shape === 'rectangle') return 'Протягніть від кута до кута або позначте два кути.';
  return 'Додавайте вершини. Замкніть контур або натисніть Enter.';
}

export function createPlanPanel(handlers: EditHudHandlers) {
  const send = handlers.planAction;
  const root = el('section', 'bell-props bell-plan');
  root.hidden = true;
  root.setAttribute('aria-label', 'Параметри плану');
  const heading = el('div', 'bell-plan__heading');
  const title = el('h1', '');
  const badge = el('span', 'bell-plan__badge');
  heading.append(title, badge);
  const metrics = el('div', 'bell-plan__metrics');
  const metric = el('strong', '');
  const secondary = el('span', '');
  metrics.append(metric, secondary);
  const hint = el('p', 'bell-plan__note');
  const warning = el('p', 'bell-plan__warning');
  warning.setAttribute('role', 'status');
  const controls = el('details', 'bell-plan__options');
  const spacious = window.matchMedia('(min-width: 901px) and (min-height: 641px)');
  const adapt = () => {
    controls.open = spacious.matches;
  };
  adapt();
  spacious.addEventListener('change', adapt);
  const summary = el('summary', '');
  const road = roadControls(send),
    zone = zoneControls(send);
  const fences = fenceControls(send);
  controls.append(summary, road.root, zone.root, fences.root);
  const row = el('div', 'bell-plan__row bell-plan__actions');
  const draw = button('Прокласти', () => send({ type: 'draw' }));
  const finish = button('Завершити', () => send({ type: 'finish' }), 'Enter');
  const cancel = button('Скасувати', () => send({ type: 'cancel' }), 'Esc');
  const back = button('↶', () => send({ type: 'back' }), 'Прибрати останню точку (Backspace)');
  back.setAttribute('aria-label', 'Прибрати останню точку');
  const remove = button('Прибрати', () => send({ type: 'remove' }), 'Delete');
  draw.className = finish.className = 'bell-plan__primary';
  remove.className = 'bell-plan__remove';
  row.append(draw, back, finish, cancel, remove);
  const legend = el('div', 'bell-plan__legend');
  legend.append(el('span', '', 'Тупик'), el('span', '', 'Без з’єднання'));
  root.append(heading, metrics, controls, hint, warning, row, legend);

  return {
    root,
    dispose() {
      spacious.removeEventListener('change', adapt);
      root.remove();
    },
    render(model: EditHudModel) {
      const p = model.plan;
      root.hidden = !p || p.tool === 'nature' || model.saveReview !== null;
      if (!p || p.tool === 'nature' || root.hidden) return;
      const isRoad = p.tool === 'road';
      const selecting = p.selected;
      const drafting = p.drawing && p.points > 0;
      road.root.hidden = !isRoad;
      zone.root.hidden = isRoad;
      fences.render(p);
      legend.hidden = !isRoad || !p.visible;
      draw.hidden = p.drawing || (!isRoad && !selecting);
      draw.disabled = !p.visible;
      finish.hidden = !drafting || (!isRoad && p.shape === 'rectangle');
      finish.disabled = !p.canFinish;
      back.hidden = finish.hidden;
      cancel.hidden = !p.drawing && !selecting;
      cancel.textContent = selecting ? 'Закрити' : 'Скасувати';
      remove.hidden = !selecting;
      remove.disabled = !p.visible || (isRoad ? !p.editable : p.dragging);
      hint.textContent = note(p);
      warning.hidden = !p.warning || model.notice === p.warning;
      warning.textContent = p.warning ?? '';
      if (isRoad) {
        road.render(p);
        title.textContent = selecting
          ? p.name || 'Без назви'
          : p.drawing
            ? 'Нова дорога'
            : 'Дороги';
        badge.textContent = p.id ?? (p.snapped ? 'Вузол' : 'Лінія');
        metric.textContent = formatCount(p.length) + ' м';
        secondary.textContent = p.mixed.kind
          ? 'Різні класи'
          : 'Ширина ' + String(ROAD_WIDTH[p.kind] ?? 5).replace('.', ',') + ' м';
        summary.textContent =
          'Клас і покриття · ' + (p.mixed.kind ? 'Різні класи' : roadLabel(p.kind));
        draw.textContent = selecting ? 'Нова' : 'Прокласти';
      } else {
        zone.render(p);
        title.textContent = selecting ? ZONE_KINDS[p.kind] : 'Нова зона';
        badge.textContent = p.id ?? (p.shape === 'polygon' ? 'Полігон' : 'Прямокутник');
        metric.textContent = formatCount(p.area) + ' м²';
        secondary.textContent = 'Вершин · ' + p.points;
        summary.textContent = 'Тип і форма · ' + ZONE_KINDS[p.kind];
        draw.textContent = 'Нова';
      }
    },
  };
}
