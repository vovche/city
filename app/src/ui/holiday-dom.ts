// The small builders of the calendar's elements.
export const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
};

export function button(
  text: string,
  onClick: () => void,
  cls = 'bell-holiday__button',
): HTMLButtonElement {
  const node = make('button', cls, text);
  node.type = 'button';
  node.onclick = onClick;
  return node;
}
