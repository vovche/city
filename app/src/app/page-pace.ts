// Chooses the start level of a machine for the new renderer, starts the governor and tells the
// diagnostics what both do.
import { createPace } from '../render/pace/pace';
import { readMachine } from '../render/pace/machine-look';
import { pickTier, tierFor } from '../render/pace/machine-tier';
import { noteEvent } from '../render/city/city-log';
import { resolveDefaultQuality } from '../render/quality-levels';
import { beginTrial, endTrial, pageProblem, refusedPages, softwareProblem } from './page-support';
import { takeResume } from './resume';
import { tabStorage } from './restart';
import type { Session } from './session';

const MB = 1024 * 1024;

/** Before anything reads the quality. Turns `params.pages` off where pages cannot be drawn. */
export function startPace(s: Session, touch: boolean): void {
  const { params, engine } = s;
  const storage = tabStorage();
  const { wasDiscarded } = document as Document & { wasDiscarded?: boolean };
  s.resume = takeResume(storage, Date.now(), wasDiscarded === true);
  s.autoQuality = resolveDefaultQuality(null, touch);
  if (!params.pages) return;
  const { _gl: gl } = engine as unknown as { _gl: WebGL2RenderingContext };
  const machine = readMachine(gl, touch);
  s.classicReason =
    pageProblem(engine) ??
    (params.pagesAsked ? null : softwareProblem(machine.gpu)) ??
    refusedPages(storage) ??
    beginTrial(storage);
  if (s.classicReason) {
    params.pages = false;
    s.classicReason = `Класичне місто: ${s.classicReason}`;
    console.warn(s.classicReason);
    return;
  }
  const endOfTrial = (): void => endTrial(storage);
  document.addEventListener('visibilitychange', endOfTrial, { once: true });
  s.onDispose(endOfTrial);
  const own = pickTier(machine);
  s.autoQuality = own.quality;
  s.pace = createPace({
    engine,
    gl,
    tier: tierFor(own, s.resume?.quality ?? params.quality ?? own.quality),
    // Benchmarks and pictures must not change under the hands of whoever takes them.
    active: params.governor ?? !navigator.webdriver,
    onChange: what => noteEvent(`pace ${what}`, 0),
  });
  s.onDispose(() => s.pace?.dispose());
}

const ms = (value: number): string => value.toFixed(1);

export function townRows(s: Session): (readonly [string, string])[] {
  const { city, pace } = s;
  if (!city || !pace) return [];
  const { stats, context } = city.renderer;
  const { tier, level, rungs, displayMs, divisor, cpuMs, gpuMs, gpuExact, pixels } = pace.report();
  return [
    ['Місто: виклики / трикутники', `${stats.draws} / ${Math.round(stats.triangles / 1000)} тис.`],
    ['Місто: процесор', `${stats.ms.toFixed(2)} мс`],
    ['Кадр: процесор / відео', `${ms(cpuMs)} / ${gpuExact ? '' : '≤ '}${ms(gpuMs)} мс`],
    ['Екран', `${ms(displayMs)} мс × ${divisor}`],
    ['Рівень', `${tier}, −${level} з ${rungs.length}, ${pixels.toFixed(2)} пкс`],
    ["Відеопам'ять", `${Math.round(context.memory.total() / MB)} МБ`],
    ...context.memory
      .rows()
      .slice(0, 8)
      .map(({ name, bytes }) => [`· ${name}`, `${(bytes / MB).toFixed(1)} МБ`] as const),
  ];
}
