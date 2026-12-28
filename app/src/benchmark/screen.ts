import type { AudioEngine } from '../audio/engine';
import { advice, type Reading } from './metrics';

export type ChapterResult = Reading & { name: string; preRoll: number };
export type Report = {
  results: ChapterResult[];
  total: Reading;
  loadMs: number;
  size: string;
  quality: string;
  backend: string;
  pages: boolean;
};
const seconds = (ms: number) => (ms / 1000).toFixed(1) + ' с';
const number = (n: number) => n.toFixed(1);
function node<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, text = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
function link(parent: HTMLElement, label: string, href: string) {
  const a = node('a', parent, label);
  a.href = href;
  return a;
}
function buttons(parent: HTMLElement, mode: string) {
  const nav = node('nav', parent);
  link(nav, 'Повторити', location.href);
  const other = new URL(location.href);
  if (mode === 'full') other.searchParams.set('scene', 'chase');
  else other.searchParams.delete('scene');
  link(nav, mode === 'full' ? 'Тільки погоня' : 'Усі сцени', other.href);
  link(nav, 'В меню', '/');
  return nav;
}
function report(panel: HTMLElement, data: Report, mode: string) {
  const { total: r, results } = data;
  const quality = ({ low: 'Низька', medium: 'Середня', high: 'Висока' } as Record<string, string>)[
    data.quality
  ];
  node(
    'small',
    panel,
    `ОХТИРКА   /   ${mode === 'chase' ? 'ПЕРЕХОПЛЕННЯ' : 'ТЕСТ ПРОДУКТИВНОСТІ'}`,
  );
  node('h1', panel, `${number(r.fps)} FPS`);
  node(
    'p',
    panel,
    `${quality} якість · ${data.size} · ${data.backend} · ${data.pages ? 'сторінки' : 'класичний рендер'}`,
  );
  const table = node('table', panel);
  function row(name: string, values?: Reading) {
    const tr = node('tr', table);
    for (const value of [
      name,
      ...(values
        ? [
            number(values.fps),
            number(values.low),
            String(values.stalls),
            Math.round(values.worst) + '',
          ]
        : ['FPS', '1% low', 'Паузи', 'Макс. мс']),
    ])
      node(values ? 'td' : 'th', tr, value);
  }
  row('Сцена');
  for (const result of results) row(result.name, result);
  if (results.length > 1) row('Разом', r);
  node(
    'p',
    panel,
    `Старт: ${seconds(data.loadMs)} · Підготовка сцен: ${seconds(results.reduce((sum, v) => sum + v.preRoll, 0))} · У тесті: ${r.frames} кадрів за ${seconds(r.ms)}.`,
  );
  node(
    'p',
    panel,
    `1% low — темп найповільнішого 1% кадрів. Паузи від 100 мс: ${r.stalls} (${seconds(r.stallMs)}).`,
  );
  node('strong', panel, advice(r));
  const nav = buttons(panel, mode);
  const file = link(
    nav,
    'Звіт JSON',
    URL.createObjectURL(
      new Blob([JSON.stringify({ version: 1, mode, ...data }, null, 2)], {
        type: 'application/json',
      }),
    ),
  );
  file.download = `okhtyrka-${mode}.json`;
}

export function createScreen(mode: 'full' | 'chase', audio: AudioEngine) {
  document.body.classList.add('benchmark');
  const root = node('main', document.body);
  root.id = 'benchmark';
  const panel = node('article', root);
  const slate = node('header', root);
  const heading = node('small', slate);
  const title = node('h1', slate);
  const timeline = node('footer', root);
  const line = node('div', timeline);
  link(root, 'Вийти', '/');
  if (!audio.muted && audio.volume > 0) {
    const toggle = node('button', root, 'Увімкнути звук');
    audio.setWorldMuted(true);
    toggle.onclick = () => {
      audio.unlock();
      audio.setWorldMuted(!audio.worldMuted);
      toggle.textContent = audio.worldMuted ? 'Увімкнути звук' : 'Вимкнути звук';
    };
  }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') location.assign('/');
    if (!e.ctrlKey && !e.metaKey) e.stopImmediatePropagation();
  };
  window.addEventListener('keydown', keys, true);
  return {
    title(name: string, index: number, count: number, duration: number) {
      root.dataset.state = 'loading';
      heading.textContent = `ОХТИРКА   /   ${index} з ${count}   ·   ${duration} с`;
      title.textContent = name;
      line.style.transform = 'scaleX(0)';
    },
    reveal() {
      root.dataset.state = 'playing';
    },
    progress(ms: number, duration: number) {
      line.style.transform = `scaleX(${ms / (1000 * duration)})`;
    },
    error(message: string) {
      root.dataset.state = 'error';
      node('h2', panel, message);
      buttons(panel, mode);
    },
    finish(data: Report) {
      root.dataset.state = 'done';
      report(panel, data, mode);
    },
  };
}
