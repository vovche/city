// Small DOM widgets shared by the HUD panels.

export const DEG = 180 / Math.PI;
export const metres = (value: number): string => `${value.toFixed(1)} м`;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(text: string, onClick: () => void, title = ''): HTMLButtonElement {
  const node = el('button', '', text);
  node.type = 'button';
  if (title) node.title = title;
  node.addEventListener('click', () => onClick());
  return node;
}

/** Colour buttons; `set` marks the current one (none when it is not in the list). */
export function swatches(
  list: readonly { name: string; label: string; hex: string }[],
  onPick: (name: string) => void,
): { root: HTMLElement; set: (current: string | null | undefined) => void } {
  const root = el('div', 'bell-swatch');
  const nodes = new Map<string, HTMLButtonElement>();
  for (const item of list) {
    const node = button('', () => onPick(item.name), item.label);
    node.style.background = item.hex;
    nodes.set(item.name, node);
    root.append(node);
  }
  return {
    root,
    set(current) {
      for (const [name, node] of nodes)
        node.setAttribute('aria-pressed', name === current ? 'true' : 'false');
    },
  };
}

/** Range input with a value label; `set` leaves the value alone while the user holds the control. */
export function slider(
  label: string,
  min: number,
  max: number,
  step: number,
  onInput: (value: number) => void,
  {
    format = metres,
    commitOnChange = false,
  }: { format?: (n: number) => string; commitOnChange?: boolean } = {},
): { root: HTMLElement; set: (value: number, min?: number, max?: number) => void } {
  const root = el('label', 'bell-slider');
  const out = el('span', '', '');
  const input = el('input', '');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.setAttribute('aria-label', label);
  const show = (value: number): void => {
    out.textContent = format(value);
    input.setAttribute('aria-valuetext', out.textContent);
  };
  input.addEventListener('input', () => {
    show(input.valueAsNumber);
    if (!commitOnChange) onInput(input.valueAsNumber);
  });
  // A focused slider would keep the editor's keys away from the canvas.
  input.addEventListener('change', () => {
    input.blur();
    if (commitOnChange) onInput(input.valueAsNumber);
  });
  input.addEventListener('pointerup', () => input.blur());
  root.append(el('span', '', label), out, input);
  return {
    root,
    set(value, nextMin = min, nextMax = max) {
      if (document.activeElement === input) return;
      input.min = String(nextMin);
      input.max = String(nextMax);
      input.value = String(value);
      show(value);
    },
  };
}
