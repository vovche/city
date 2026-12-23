// Shared by a whole street, a single road, or the homes in a private zone.
import { ROAD_FENCES, type FenceMix } from './plan';
import type { EditHudHandlers } from './hud-types';
import type { RoadPanel, ZonePanel } from './tools/plan-types';
import { button, el } from './hud-widgets';

export function fenceControls(send: EditHudHandlers['planAction']) {
  let forHomes = false;
  const change = (fences?: FenceMix) =>
    send(forHomes ? { type: 'private', patch: { fences } } : { type: 'policy', patch: { fences } });
  const mix = el('details', 'bell-plan__mix');
  const summary = el('summary', '');
  const list = el('div', 'bell-plan__weights');
  const inputs = ROAD_FENCES.map(f => {
    const label = el('label', '');
    const chip = el('i', '');
    chip.style.backgroundColor = f.hex;
    const input = el('input', '');
    input.type = 'number';
    input.min = '0';
    input.step = 'any';
    input.inputMode = 'decimal';
    input.setAttribute('aria-label', 'Вага · ' + f.label);
    input.dataset.fence = f.name;
    label.append(chip, el('span', '', f.label), input);
    list.append(label);
    return input;
  });
  const actions = el('div', 'bell-plan__row');
  const apply = button('Застосувати', () => {
    const weights: Record<string, number> = {};
    for (const input of inputs) {
      if (!input.reportValidity()) return;
      if (input.value) weights[input.dataset.fence!] = input.valueAsNumber;
    }
    if (!Object.values(weights).some(w => w > 0)) {
      const first = inputs[0]!;
      first.setCustomValidity('Вкажіть хоча б одну додатну вагу.');
      first.reportValidity();
      first.setCustomValidity('');
      return;
    }
    change(weights);
    mix.open = false;
  });
  apply.className = 'bell-plan__primary';
  const reset = button('За замовчуванням', () => {
    change();
    for (const input of inputs) input.value = '';
    mix.open = false;
  });
  actions.append(apply, reset);
  mix.append(
    summary,
    el(
      'p',
      'bell-plan__note',
      'Вага визначає частку кожного типу огорожі. Залиште поле порожнім, щоб пропустити тип.',
    ),
    list,
    actions,
  );
  let key = '';
  return {
    root: mix,
    render(p: RoadPanel | ZonePanel) {
      forHomes = p.tool === 'zone';
      mix.hidden =
        !p.visible || (p.tool === 'road' ? !p.editable : p.kind !== 'private' || p.dragging);
      const mixed = p.tool === 'road' && p.mixed.fences;
      const next = JSON.stringify([
        p.tool,
        p.selected,
        p.id,
        p.tool === 'road' && p.whole,
        p.policy.fences,
        mixed,
      ]);
      if (key === next) return;
      key = next;
      const weights = mixed ? undefined : p.policy.fences;
      for (const input of inputs) input.value = String(weights?.[input.dataset.fence!] ?? '');
      const count = Object.values(weights ?? {}).filter(w => w > 0).length;
      summary.textContent =
        'Паркани · ' + (mixed ? 'різні суміші' : count ? 'типів ' + count : 'за замовчуванням');
      mix.open = false;
    },
  };
}
