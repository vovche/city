// Lightweight on-screen diagnostics: FPS, engine indicator, extended
// numbers and a 60 s frame-time sparkline. Nothing runs while every part is disabled or the HUD is hidden.
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Scene } from '@babylonjs/core/scene';
import type { BellStats } from '../debug/bell-debug';
import type { ShaderErrorEntry } from '../render/shader-guard';
import { BUILD_LABEL } from './build-info';
import { anyDiagEnabled, type DiagSettings } from './diag-settings';
import { mountHud, unmountHud } from './hud-regions';
import { DiagChart } from './diag-chart';

const DOM_UPDATE_MS = 500;
const CHART_EVERY_TICKS = 4; // 2 s per sparkline sample
const FRAME_WINDOW_MS = 5000;
const FRAME_AVG_MS = 1000;

export interface DiagnosticsOptions {
  engine: Engine;
  scene: Scene;
  /** Same source as `__bell.stats()`. */
  getStats(): BellStats;
  getShaderErrors?: () => readonly ShaderErrorEntry[];
  initial: DiagSettings;
  /** Why WebGPU was asked for and not used; appended to the engine line. */
  engineNote?: string | null;
  /** More rows of the extended numbers: the town and its memory. */
  getTown?: () => readonly (readonly [label: string, value: string])[];
}

export interface Diagnostics {
  /** Called once per rendered frame with the frame interval in ms; no-op when inactive. */
  onFrame(frameMs: number): void;
  setSettings(settings: DiagSettings): void;
  setHudHidden(hidden: boolean): void;
  /** Sync immediate state (e.g. after a setting change) without waiting for the timer. */
  refresh(): void;
  dispose(): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  return el;
}

export function createDiagnostics(options: DiagnosticsOptions): Diagnostics {
  const { engine, scene } = options;
  let settings = { ...options.initial };
  let hudHidden = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let ticks = 0;
  const frameTimes: { t: number; ms: number }[] = [];
  let lastFrameMs = 0;

  const root = element('aside', 'bell-hud-panel bell-diag');
  root.id = 'bell-diag';
  root.setAttribute('aria-label', 'Діагностика');
  root.hidden = true;

  const fpsRow = element('div', 'bell-diag__row bell-diag__fps');
  fpsRow.id = 'bell-fps';
  const engineRow = element('div', 'bell-diag__row bell-diag__engine');

  const buildRow = element('div', 'bell-diag__row bell-diag__build');
  buildRow.textContent = `Версія ${BUILD_LABEL}`;

  const extended = element('dl', 'bell-diag__ext');
  const extRows: Record<string, { row: HTMLElement; value: HTMLElement }> = {};
  const addRow = (id: string, label: string): HTMLElement => {
    const row = element('div', 'bell-diag__kv');
    const dt = element('dt', 'bell-diag__key');
    dt.textContent = label;
    const dd = element('dd', 'bell-diag__val');
    row.append(dt, dd);
    extended.append(row);
    extRows[id] = { row, value: dd };
    return dd;
  };
  addRow('p95', 'p95 кадру');
  addRow('draw', 'Виклики малювання');
  addRow('active', 'Активні меші');
  addRow('triangles', 'Трикутники');
  addRow('tiles', 'Тайли');
  addRow('heap', "Пам'ять JS");

  const chartCanvas = element('canvas', 'bell-diag__chart');
  chartCanvas.width = 232;
  chartCanvas.height = 33;
  const chart = new DiagChart(chartCanvas);
  const shaderTitle = element('div', 'bell-diag__shader');
  shaderTitle.hidden = true;
  const shaderList = element('div', 'bell-diag__shader-list');
  shaderList.hidden = true;
  const shaderLines: HTMLElement[] = [];

  root.append(buildRow, fpsRow, engineRow, extended, chartCanvas, shaderTitle, shaderList);
  mountHud(root, 'left', { order: 5 });

  const engineLabel = (): string => {
    const isGpu = (engine as unknown as { isWebGPU?: boolean }).isWebGPU === true;
    const version = (engine as unknown as { webGLVersion?: number }).webGLVersion ?? 1;
    const api = isGpu ? 'WebGPU' : version >= 2 ? 'WebGL2' : 'WebGL';
    let renderer = '';
    try {
      renderer =
        (engine as unknown as { getGlInfo?: () => { renderer?: string } }).getGlInfo?.()
          ?.renderer ?? '';
    } catch {
      renderer = '';
    }
    const base = renderer ? `${api} · ${renderer}` : api;
    return options.engineNote ? `${base} · ${options.engineNote}` : base;
  };

  const frameStats = (now: number): { p95: number | null; avg: number | null } => {
    while (frameTimes.length && now - frameTimes[0]!.t > FRAME_WINDOW_MS) frameTimes.shift();
    if (!frameTimes.length) return { p95: null, avg: null };
    const sorted = frameTimes.map(item => item.ms).sort((a, b) => a - b);
    const p95Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
    const recent = frameTimes.filter(item => now - item.t <= FRAME_AVG_MS);
    const recentMs = (recent.length ? recent : frameTimes).map(item => item.ms);
    const avg = recentMs.reduce((sum, ms) => sum + ms, 0) / recentMs.length;
    return { p95: sorted[p95Index] ?? null, avg };
  };

  const showShaderErrors = (): void => {
    const list = options.getShaderErrors?.() ?? [];
    shaderTitle.hidden = list.length === 0;
    shaderList.hidden = list.length === 0;
    if (list.length === 0) return;
    const total = list.reduce((sum, item) => sum + item.count, 0);
    shaderTitle.textContent = `Помилки шейдерів: ${total}`;
    for (let index = 0; index < 3; index++) {
      let line = shaderLines[index];
      if (!line) {
        line = element('div', 'bell-diag__shader-line');
        shaderList.append(line);
        shaderLines.push(line);
      }
      const item = list[index];
      line.hidden = !item;
      if (!item) continue;
      const suffix = item.failed ? 'не малюється' : item.fallback ? 'спрощено' : item.reason;
      line.textContent = `${item.material} — ${suffix}`;
    }
  };

  const updateDom = (): void => {
    const now = performance.now();
    const { p95, avg } = frameStats(now);
    const fps = engine.getFps();
    const frameMs = avg ?? lastFrameMs ?? (fps > 0 ? 1000 / fps : 0);
    fpsRow.textContent = `${Math.round(fps)} кадрів/с · ${frameMs.toFixed(1)} мс`;
    engineRow.textContent = engineLabel();

    const stats = options.getStats();
    extRows.p95!.value.textContent = p95 === null ? '—' : `${p95.toFixed(1)} мс`;
    extRows.draw!.value.textContent = String(stats.drawCalls);
    extRows.active!.value.textContent = String(scene.getActiveMeshes().length);
    extRows.triangles!.value.textContent = String(stats.triangles);
    extRows.tiles!.value.textContent = stats.tiles
      ? `${stats.tiles.loaded} / ${stats.tiles.deferred}`
      : '—';
    const mem = (
      performance as unknown as {
        memory?: { usedJSHeapSize?: number; totalJSHeapSize?: number };
      }
    ).memory;
    extRows.heap!.value.textContent =
      mem && typeof mem.usedJSHeapSize === 'number'
        ? `${Math.round(mem.usedJSHeapSize / 1048576)} / ${Math.round((mem.totalJSHeapSize ?? 0) / 1048576)} МБ`
        : '—';
    if (settings.extended)
      for (const [label, text] of options.getTown?.() ?? [])
        (extRows[label]?.value ?? addRow(label, label)).textContent = text;
    showShaderErrors();
  };

  const pushChart = (): void => {
    const now = performance.now();
    const { avg } = frameStats(now);
    chart.push({ frameMs: avg ?? lastFrameMs });
  };

  const tick = (): void => {
    ticks++;
    updateDom();
    if (settings.graphs) {
      if (ticks % CHART_EVERY_TICKS === 0) pushChart();
    }
  };

  const syncTimer = (): void => {
    const active = anyDiagEnabled(settings) && !hudHidden;
    if (active && timer === null) {
      timer = setInterval(tick, DOM_UPDATE_MS);
      if (settings.graphs) {
        chart.draw();
        pushChart();
      }
    } else if (!active && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  const applyVisibility = (): void => {
    const any = anyDiagEnabled(settings);
    root.hidden = !any;
    fpsRow.hidden = !settings.fps;
    engineRow.hidden = !settings.engine;
    extended.hidden = !settings.extended;
    chartCanvas.hidden = !settings.graphs;
    if (any) {
      updateDom();
      if (settings.graphs) chart.draw();
    }
  };

  const refresh = (): void => {
    applyVisibility();
    if (!root.hidden) updateDom();
  };

  applyVisibility();
  syncTimer();

  return {
    onFrame(frameMs: number): void {
      if (timer === null) return;
      if (!settings.fps && !settings.extended && !settings.graphs) return;
      if (!Number.isFinite(frameMs) || frameMs <= 0) return;
      lastFrameMs = frameMs;
      frameTimes.push({ t: performance.now(), ms: frameMs });
      if (frameTimes.length > 1200) frameTimes.shift();
    },
    setSettings(next: DiagSettings): void {
      settings = { ...next };
      applyVisibility();
      syncTimer();
      refresh();
    },
    setHudHidden(hidden: boolean): void {
      if (hudHidden === hidden) return;
      hudHidden = hidden;
      syncTimer();
      if (!hidden) refresh();
    },
    refresh,
    dispose(): void {
      if (timer !== null) clearInterval(timer);
      timer = null;
      unmountHud(root);
    },
  };
}
