// Right panel of the city builder: the properties of the selection, or the picks of the placing
// tool when nothing is selected. The controls are built once; `render` only updates their values.
import { projectControls } from './hud-projects';
import { toolLabel } from './categories';
import type { Tool } from './editor-types';
import { ROOFS, TREES, WALLS } from './palette';
import { storeyLabel } from './review';
import { ROAD_FENCES } from './plan';
import {
  ADDED_MAX_M,
  ADDED_MIN_M,
  FENCE_HEIGHT_MAX,
  FENCE_HEIGHT_MIN,
  LEVELS_MAX,
  type AddedBuilding,
} from './session';
import type { EditHudHandlers, EditHudModel, EditSelection } from './hud-types';
import { button, DEG, el, metres, slider, swatches } from './hud-widgets';

const NO_SELECTION: EditSelection = {
  kind: 'placed',
  address: null,
  id: '',
  dx: 0,
  dz: 0,
  yaw: 0,
  removed: false,
  length: 1,
  width: 1,
  baseLength: null,
  baseWidth: null,
  wall: null,
  roof: null,
  added: null,
  fence: null,
  tree: null,
};

export interface PropsPanel {
  root: HTMLElement;
  render(model: EditHudModel): void;
}

const show = (node: HTMLElement, text: string | null): void => {
  node.textContent = text ?? '';
  node.hidden = text === null;
};

export function createPropsPanel(handlers: EditHudHandlers): PropsPanel {
  const props = el('section', 'bell-props');
  const title = el('h1', '', 'Властивості');
  const idLine = el('p', 'bell-edit__selected');
  const projects = projectControls(handlers);
  props.append(title, idLine, projects.root);
  const section = (...nodes: HTMLElement[]): HTMLElement => {
    const box = el('div', 'bell-props__box');
    box.append(...nodes);
    box.hidden = true;
    props.append(box);
    return box;
  };
  const heading = (text: string): HTMLElement => el('h2', '', text);

  // The controls' handlers read the selection of the last render.
  let selection: EditSelection = NO_SELECTION;
  const base = (): EditSelection | null => (selection.kind === 'building' ? selection : null);
  const added = (): AddedBuilding | null => selection.added;

  const lengthSlider = slider('Довжина', ADDED_MIN_M, ADDED_MAX_M, 0.5, value => {
    if (added()) handlers.patchAdded({ length: value });
    else handlers.setOption('length', value);
  });
  const widthSlider = slider('Ширина', ADDED_MIN_M, ADDED_MAX_M, 0.5, value => {
    if (added()) handlers.patchAdded({ width: value });
    else handlers.setOption('width', value);
  });
  const sizeBox = section(heading('Розмір'), lengthSlider.root, widthSlider.root);
  // A base building is stretched by multipliers; the sliders are its metres, 0.5x..2x of the outline.
  const baseLengthSlider = slider('Довжина', 1, 100, 0.1, value => {
    const s = base();
    if (s?.baseWidth) handlers.setBaseSize(value, s.baseWidth * s.width);
  });
  const baseWidthSlider = slider('Ширина', 1, 100, 0.1, value => {
    const s = base();
    if (s?.baseLength) handlers.setBaseSize(s.baseLength * s.length, value);
  });
  const baseSizeBox = section(
    heading('Розмір контуру'),
    baseLengthSlider.root,
    baseWidthSlider.root,
  );
  const levelsInput = el('select', '');
  for (let n = 1; n <= LEVELS_MAX; n++) {
    const option = el('option', '', storeyLabel(n));
    option.value = String(n);
    levelsInput.append(option);
  }
  levelsInput.addEventListener('change', () => {
    const value = Number(levelsInput.value);
    if (added()) handlers.patchAdded({ levels: value });
    else handlers.setOption('levels', value);
    levelsInput.blur();
  });
  const levelsBox = section(heading('Поверхи'), levelsInput);
  const wallSwatches = swatches(WALLS, name => {
    if (added()) handlers.patchAdded({ wall: name });
    else if (base()) handlers.setColour('wall', name);
    else handlers.setOption('wall', name);
  });
  const wallBox = section(heading('Стіни'), wallSwatches.root);
  const roofSwatches = swatches(ROOFS, name => {
    if (added()) handlers.patchAdded({ roof: name });
    else if (base()) handlers.setColour('roof', name);
    else handlers.setOption('roof', name);
  });
  const roofBox = section(heading('Дах'), roofSwatches.root);
  const resetBox = section(
    heading('Кольори'),
    button('Як у світі (скинути)', () => {
      handlers.setColour('wall', null);
      handlers.setColour('roof', null);
    }),
  );
  const fenceSwatches = swatches(ROAD_FENCES, name => {
    if (selection.fence) handlers.patchFence({ type: name });
    else handlers.setOption('fence', name);
  });
  const fenceHeightSlider = slider('Висота', FENCE_HEIGHT_MIN, FENCE_HEIGHT_MAX, 0.1, value => {
    if (selection.fence) handlers.patchFence({ height: value });
    else handlers.setOption('fenceHeight', value);
  });
  const fenceBox = section(heading('Паркан'), fenceSwatches.root, fenceHeightSlider.root);
  const treeSwatches = swatches(TREES, name => {
    if (selection.tree) handlers.patchTree({ kind: name });
    else handlers.setOption('tree', name);
  });
  const treeBox = section(heading('Порода'), treeSwatches.root);
  const deleteButton = button('Видалити (Del)', () => handlers.removeSelected());
  const restoreButton = button('Повернути будинок', () => handlers.removeSelected());
  const actions = section(deleteButton, restoreButton);
  // Buttons for what the keys do too: turn, move, camera, and the way back to the world's own.
  const turnLeft = button('↺ на 15°', () => handlers.rotateStep(1), 'R');
  const turnRight = button('↻ на 15°', () => handlers.rotateStep(-1), 'Shift+R');
  const toCamera = button('Показати камерою', () => handlers.focusSelected(), 'F');
  const step = (dx: number, dz: number, text: string, title: string) =>
    button(text, () => handlers.nudge(dx, dz), title);
  const pad = el('div', 'bell-pad');
  const up = step(0, -1, '↑', 'на 1 м на північ (стрілки, Shift — 5 м)');
  const down = step(0, 1, '↓', 'на 1 м на південь');
  const left = step(-1, 0, '←', 'на 1 м на захід');
  const right = step(1, 0, '→', 'на 1 м на схід');
  pad.append(up, left, down, right);
  const moveBox = section(
    heading('Розгорнути'),
    turnLeft,
    turnRight,
    heading('Зсунути'),
    pad,
    toCamera,
  );
  const clearMove = button('Скинути рух і поворот', () => handlers.resetTransform());
  const clearSize = button('Скинути розмір', () => handlers.resetSize());
  const clearBox = section(clearMove, clearSize);
  let model!: EditHudModel;
  const pickOf = (tool: Tool): boolean => selection === NO_SELECTION && model.tool === tool;

  return {
    root: props,
    render(next) {
      model = next;
      // While the save window is up, the property panel steps aside: one decision at a time.
      props.hidden =
        model.saveReview !== null ||
        model.plan !== null ||
        (model.tool === 'select' && !model.selection);
      if (props.hidden) return;
      projects.render(model);
      selection = model.selection ?? NO_SELECTION;
      const b = base();
      const a = selection.added;
      const f = selection.fence;
      const t = selection.tree;
      const none = selection === NO_SELECTION;
      title.textContent = b
        ? 'Будинок'
        : a
          ? 'Новий будинок'
          : f
            ? 'Паркан'
            : t
              ? 'Дерево'
              : none
                ? toolLabel(model.tool)
                : 'Властивості';
      show(
        idLine,
        b
          ? b.removed
            ? `${b.address ?? b.id} — видалено`
            : `${b.address ? `${b.address}\n` : ''}${b.id}\ndx ${b.dx.toFixed(2)}  dz ${b.dz.toFixed(2)}  кут ${(b.yaw * DEG).toFixed(1)}°`
          : a
            ? `${a.id} · ${metres(a.length)} × ${metres(a.width)} · ${storeyLabel(a.levels)}`
            : f
              ? `${f.id} · точок: ${f.pts.length}`
              : t
                ? `${t.id}`
                : none && model.tool === 'bulldozer'
                  ? model.demolition
                    ? 'Прибрати «' + model.demolition + '» · Ctrl+Z поверне.'
                    : 'Виберіть об’єкт під червоним підсвічуванням. Ctrl+Z поверне його.'
                  : none && model.tool !== 'select'
                    ? 'Клікніть на карті — або тягніть, щоб задати розмір.'
                    : 'Нічого не вибрано: клікніть на обʼєкті у «Виборі» (клавіша 3).',
      );
      // A group has no single set of properties: say how many, offer what works for all.
      const group = model.groupSize > 0;
      if (group) title.textContent = `Вибрано обʼєктів: ${model.groupSize + 1}`;
      if (group)
        idLine.textContent =
          'Разом їх можна посунути (стрілки, тягнути), розгорнути (R) і видалити (Del).';
      sizeBox.hidden = group || (!a && !pickOf('building'));
      baseSizeBox.hidden = !b || b.removed || group;
      levelsBox.hidden = (!a && !pickOf('building')) || group;
      wallBox.hidden = (!b && !a && !pickOf('building')) || group;
      roofBox.hidden = (!b && !a && !pickOf('building')) || group;
      resetBox.hidden = !b || group;
      fenceBox.hidden = (!f && !pickOf('fence')) || group;
      treeBox.hidden = (!t && !pickOf('tree')) || group;
      const deletable = (b && !b.removed) || a || f || t;
      actions.hidden = !b && !deletable;
      moveBox.hidden = (!b && !a) || group;
      clearBox.hidden = !b || b.removed || group;
      clearMove.disabled = b ? b.dx === 0 && b.dz === 0 && b.yaw === 0 : true;
      clearSize.disabled = b ? b.length === 1 && b.width === 1 : true;
      restoreButton.hidden = !b || !b.removed;
      deleteButton.hidden = !deletable;
      if (b && !b.removed) {
        baseLengthSlider.set(b.baseLength! * b.length, b.baseLength! * 0.5, b.baseLength! * 2);
        baseWidthSlider.set(b.baseWidth! * b.width, b.baseWidth! * 0.5, b.baseWidth! * 2);
        wallSwatches.set(b.wall);
        roofSwatches.set(b.roof);
      } else if (a) {
        lengthSlider.set(a.length);
        widthSlider.set(a.width);
        if (document.activeElement !== levelsInput) levelsInput.value = String(a.levels);
        wallSwatches.set(a.wall);
        roofSwatches.set(a.roof);
      } else if (pickOf('building')) {
        lengthSlider.set(model.options.length);
        widthSlider.set(model.options.width);
        if (document.activeElement !== levelsInput)
          levelsInput.value = String(model.options.levels);
        wallSwatches.set(model.options.wall);
        roofSwatches.set(model.options.roof);
      }
      if (f) {
        fenceSwatches.set(f.type);
        fenceHeightSlider.set(f.height);
      } else if (pickOf('fence')) {
        fenceSwatches.set(model.options.fence);
        fenceHeightSlider.set(model.options.fenceHeight);
      }
      if (t) treeSwatches.set(t.kind);
      else if (pickOf('tree')) treeSwatches.set(model.options.tree);
    },
  };
}
