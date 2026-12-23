// Rows of the dashboard: a switch, a slider, a choice of several, a plain action.
import type { Binding } from './settings-port';

export interface Row {
  element: HTMLElement;
  /** Re-reads the value. */
  sync(): void;
}

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function switchRow(id: string, label: string, binding: Binding<boolean>): Row {
  const row = element('label', 'dash__row');
  const input = element('input', 'dash__switch');
  input.type = 'checkbox';
  input.id = id;
  input.setAttribute('role', 'switch');
  input.addEventListener('change', () => binding.set(input.checked));
  row.append(element('span', '', label), input);
  return { element: row, sync: () => void (input.checked = binding.get()) };
}

export interface SliderRange {
  min: number;
  max: number;
  step: number;
  format(value: number): string;
}

export const PERCENT: SliderRange = {
  min: 0,
  max: 1,
  step: 0.05,
  format: value => `${Math.round(value * 100)}%`,
};

export function sliderRow(
  id: string,
  label: string,
  range: SliderRange,
  binding: Binding<number>,
): Row {
  const row = element('label', 'dash__row');
  const input = element('input', 'dash__slider');
  input.type = 'range';
  input.id = id;
  input.min = String(range.min);
  input.max = String(range.max);
  input.step = String(range.step);
  const value = element('output', 'dash__value');
  const show = (): void => void (value.textContent = range.format(Number(input.value)));
  input.addEventListener('input', () => {
    binding.set(Number(input.value));
    show();
  });
  row.append(element('span', '', label), input, value);
  return {
    element: row,
    sync() {
      input.value = String(binding.get());
      show();
    },
  };
}

export function choiceRow<T extends string | null>(
  id: string,
  label: string,
  choices: ReadonlyArray<readonly [T, string]>,
  binding: Binding<T>,
): Row {
  const row = element('div', 'dash__row dash__row--choice');
  row.id = id;
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', label);
  const group = element('div', 'dash__choices');
  const buttons = choices.map(([value, text]) => {
    const button = element('button', 'dash__choice', text);
    button.type = 'button';
    button.dataset.value = value ?? 'auto';
    button.addEventListener('click', () => {
      binding.set(value);
      sync();
    });
    return button;
  });
  const sync = (): void => {
    const current = binding.get();
    buttons.forEach((button, i) =>
      button.setAttribute('aria-pressed', String(choices[i]![0] === current)),
    );
  };
  group.append(...buttons);
  row.append(element('span', '', label), group);
  return { element: row, sync };
}

export function actionRow(id: string, label: string, onClick: () => void): Row {
  const button = element('button', 'city-button dash__action', label);
  button.type = 'button';
  button.id = id;
  button.addEventListener('click', onClick);
  return { element: button, sync: () => undefined };
}
