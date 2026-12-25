// The reading timer: a bar that fills while the text may be read; only then the buttons work.
// The time stands still while the page is hidden or the menu covers it.
const TICK_MS = 100;

export interface Gate {
  bar: HTMLElement;
  stop(): void;
}

export function readingGate(
  ms: number,
  buttons: readonly HTMLButtonElement[],
  paused: () => boolean,
  ready: () => void = () => {},
): Gate {
  const bar = document.createElement('div');
  bar.className = 'bell-holiday__reading';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', 'Час на читання');
  const fill = document.createElement('i');
  bar.append(fill);
  for (const button of buttons) button.disabled = true;
  let read = 0;
  let last = performance.now();
  const timer = window.setInterval(() => {
    const now = performance.now();
    if (!document.hidden && !paused()) read += now - last;
    last = now;
    const share = Math.min(1, read / ms);
    fill.style.width = `${share * 100}%`;
    bar.setAttribute('aria-valuenow', String(Math.round(share * 100)));
    if (share < 1) return;
    clearInterval(timer);
    bar.classList.add('is-read');
    for (const button of buttons) button.disabled = false;
    ready();
  }, TICK_MS);
  return { bar, stop: () => clearInterval(timer) };
}
