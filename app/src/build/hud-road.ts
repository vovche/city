// Persistent street controls. Coalesce a whole material mixture into one explicit
// operation so that tabbing through its inputs cannot leave several undo steps.
import {
  ROAD_KINDS,
  ROAD_NAME_LIMIT,
  SURFACES,
  roadLabel,
  type RoadKind,
  type Surface,
} from './plan';
import { ROAD_COLOUR } from './plan-symbols';
import type { EditHudHandlers } from './hud-types';
import type { RoadPanel } from './tools/plan-types';
import { button, el } from './hud-widgets';

function field(title: string, node: HTMLElement): HTMLLabelElement {
  const label = el('label', 'bell-plan__field');
  label.append(el('span', '', title), node);
  return label;
}
function choices(values: Record<string, string>): HTMLSelectElement {
  const select = el('select', '');
  for (const [value, label] of Object.entries(values)) select.append(new Option(label, value));
  return select;
}

// A passive placeholder lets the operator explicitly apply an existing value
// to all ways, even when it already belongs to the clicked segment.
function mixedOption(select: HTMLSelectElement) {
  const mixed = new Option('Різні значення', 'mixed');
  mixed.disabled = true;
  mixed.hidden = true;
  select.prepend(mixed);
}

export function roadControls(send: EditHudHandlers['planAction']) {
  const root = el('div', 'bell-plan__road');
  const fields = el('fieldset', '');
  const scope = el('div', 'bell-plan__row bell-plan__choice');
  const whole = button('Вся вулиця', () => send({ type: 'street', all: true }));
  const one = button('Цей відрізок', () => send({ type: 'street', all: false }));
  scope.append(whole, one);
  const name = el('input', '');
  name.type = 'text';
  name.maxLength = ROAD_NAME_LIMIT;
  name.placeholder = 'Без назви';
  name.autocomplete = 'off';
  name.addEventListener('input', () => send({ type: 'name', name: name.value }));
  name.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      name.blur();
    }
  });
  const nameField = field('Назва', name);
  const kind = choices(ROAD_KINDS);
  const inherited = new Option('', '');
  kind.prepend(inherited);
  kind.addEventListener('change', () => {
    send({ type: 'policy', patch: { kind: (kind.value as RoadKind) || undefined } });
    kind.blur();
  });
  const kindField = field('Клас', kind);
  kind.dataset.road = 'kind';
  const surface = choices({ '': 'За класом', ...SURFACES });
  surface.dataset.road = 'surface';
  surface.addEventListener('change', () => {
    send({ type: 'policy', patch: { surface: (surface.value as Surface) || undefined } });
    surface.blur();
  });
  mixedOption(kind);
  mixedOption(surface);
  const reset = button('Скинути правки', () => send({ type: 'reset' }));
  reset.className = 'bell-plan__reset';
  fields.append(nameField, kindField, field('Покриття', surface), reset);
  root.append(scope, fields);
  return {
    root,
    render(p: RoadPanel) {
      const mapped = p.selected && !p.id?.startsWith('r/');
      fields.disabled = !p.editable || !p.visible;
      whole.disabled = one.disabled = !p.visible;
      scope.hidden = p.ways < 2;
      whole.textContent = 'Вся вулиця · ' + p.ways;
      whole.setAttribute('aria-pressed', String(p.whole));
      one.setAttribute('aria-pressed', String(!p.whole));
      nameField.hidden = p.selected;
      if (document.activeElement !== name) name.value = p.name;
      inherited.hidden = !mapped;
      inherited.text = mapped
        ? p.mixed.kind
          ? 'За картою'
          : 'З карти · ' + roadLabel(p.baseKind)
        : '';
      kind.value = p.mixed.kind ? 'mixed' : (p.policy.kind ?? '');
      kind.style.setProperty('--road-colour', ROAD_COLOUR[p.kind] ?? '#93d2ce');
      surface.value = p.mixed.surface ? 'mixed' : (p.policy.surface ?? '');
      reset.hidden = !p.canReset;
    },
  };
}
