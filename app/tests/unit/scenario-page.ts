// As much of the page as the windows and buttons of a scenario touch, for tests without a browser.
import { afterEach, beforeEach } from 'bun:test';

export class PageElement extends EventTarget {
  hidden = false;
  disabled = false;
  id = '';
  className = '';
  text = '';
  scrollTop = 0;
  scrollHeight = 0;
  style = {};
  isContentEditable = false;
  children: PageElement[] = [];
  parentElement: PageElement | null = null;
  onclick: (() => void) | null = null;
  readonly attributes = new Set<string>();
  constructor(readonly tagName = 'DIV') {
    super();
  }
  get textContent(): string {
    return this.text + this.children.map(child => child.textContent).join(' ');
  }
  set textContent(text: string) {
    this.text = text;
    this.children = [];
  }
  append(...nodes: (PageElement | string)[]): void {
    for (const node of nodes) {
      const child = typeof node === 'string' ? new PageElement('#text') : node;
      if (typeof node === 'string') child.text = node;
      child.parentElement = this;
      this.children.push(child);
    }
  }
  replaceChildren(...nodes: PageElement[]): void {
    this.children = [];
    this.append(...nodes);
  }
  remove(): void {
    const { parentElement } = this;
    if (parentElement)
      parentElement.children = parentElement.children.filter(child => child !== this);
  }
  setAttribute(name: string): void {
    this.attributes.add(name);
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
  toggleAttribute(name: string, on: boolean): void {
    if (on) this.attributes.add(name);
    else this.attributes.delete(name);
  }
  blur(): void {}
  click(): void {
    if (!this.disabled) this.onclick?.();
  }
  find(match: (element: PageElement) => boolean): PageElement | undefined {
    if (match(this)) return this;
    for (const child of this.children) {
      const found = child.find(match);
      if (found) return found;
    }
    return undefined;
  }
}

const NAMES = [
  'document',
  'window',
  'HTMLElement',
  'addEventListener',
  'removeEventListener',
] as const;
const globals = globalThis as unknown as Record<string, unknown>;
let real: [string, PropertyDescriptor | undefined][] = [];
export const page = {
  /** Every element made since the test began. */
  made: [] as PageElement[],
  keys: new EventTarget(),
  /** Run when the test ends. */
  leave: [] as (() => void)[],
};

/** Every test of the file that calls it gets a fresh page. */
export function useScenarioPage(): void {
  beforeEach(() => {
    real = NAMES.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
    page.made = [];
    page.keys = new EventTarget();
    const createElement = (tag: string) => {
      const element = new PageElement(tag.toUpperCase());
      page.made.push(element);
      return element;
    };
    const own: Record<(typeof NAMES)[number], unknown> = {
      document: { createElement, body: new PageElement('BODY') },
      window: globalThis,
      HTMLElement: PageElement,
      addEventListener: page.keys.addEventListener.bind(page.keys),
      removeEventListener: page.keys.removeEventListener.bind(page.keys),
    };
    for (const name of NAMES)
      Object.defineProperty(globalThis, name, {
        configurable: true,
        writable: true,
        value: own[name],
      });
  });
  afterEach(() => {
    page.leave.forEach(run => run());
    page.leave = [];
    for (const [name, was] of real)
      if (was) Object.defineProperty(globalThis, name, was);
      else delete globals[name];
  });
}
