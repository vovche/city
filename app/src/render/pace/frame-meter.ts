// Turns the times of single frames into windows the governor can judge. No garbage per frame.
import type { FrameWindow } from './governor';

/** Refresh rates of real displays, ms per picture. */
const DISPLAYS_MS = [
  1000 / 240,
  1000 / 165,
  1000 / 144,
  1000 / 120,
  1000 / 100,
  1000 / 90,
  1000 / 75,
  1000 / 60,
];
const USUAL_DISPLAY_MS = 1000 / 60;
/** Refreshes that tell the display. After a stall browsers send a few in a hurry: not those count. */
const DISPLAY_SAMPLES = 90;
const DISPLAY_SHARE = 0.4;
/** Looks in a row that must agree before the display is taken for a faster or a slower one. */
const FASTER_LOOKS = 2;
const SLOWER_LOOKS = 4;
const WINDOW_MS = 2000;
const MOST_FRAMES = 600;
const COST_SHARE = 0.75;
const LATE_FACTOR = 1.5;
/** After a pause (hidden tab, dialog) the next interval says nothing, ms. */
const PAUSE_MS = 500;

/** The display whose refresh fits the interval best; 60 Hz for everything slower. */
export function displayOf(intervalMs: number): number {
  if (!(intervalMs > 0)) return USUAL_DISPLAY_MS;
  let best = USUAL_DISPLAY_MS;
  for (const display of DISPLAYS_MS)
    if (Math.abs(display - intervalMs) < Math.abs(best - intervalMs)) best = display;
  return best;
}

/** Value below which `share` of the first `count` numbers lie; sorts them in place. */
export function percentile(values: Float32Array, count: number, share: number): number {
  if (!count) return 0;
  const used = values.subarray(0, count).sort();
  return used[Math.min(count - 1, Math.floor(count * share))]!;
}

export interface FrameMeter {
  /** Every refresh of the display, also those that show no new frame. */
  refresh(now: number): void;
  /** A frame was drawn at `now` in `cpuMs`; `divisor`: refreshes per frame. */
  frame(now: number, cpuMs: number, divisor: number): void;
  /** The GPU needed this long for a recent frame. */
  gpu(ms: number): void;
  /** The finished window, every two seconds, or null. The object is reused. */
  take(now: number): Readonly<FrameWindow> | null;
  readonly displayMs: number;
  /** Processor and GPU time of the last window, ms. */
  readonly cpuMs: number;
  readonly gpuMs: number;
}

export function createFrameMeter(): FrameMeter {
  const refreshes = new Float32Array(DISPLAY_SAMPLES);
  const cpu = new Float32Array(MOST_FRAMES);
  const gpu = new Float32Array(MOST_FRAMES);
  const result: FrameWindow = { costMs: 0, displayMs: USUAL_DISPLAY_MS, late: 0 };
  let refreshCount = 0;
  let frames = 0;
  let gpuFrames = 0;
  let late = 0;
  let lastRefresh = 0;
  let lastFrame = 0;
  let from = 0;
  let displayMs = USUAL_DISPLAY_MS;
  let known = false;
  let otherMs = 0;
  let otherLooks = 0;
  let cpuMs = 0;
  let gpuMs = 0;

  return {
    get displayMs() {
      return displayMs;
    },
    get cpuMs() {
      return cpuMs;
    },
    get gpuMs() {
      return gpuMs;
    },
    refresh(now) {
      const interval = now - lastRefresh;
      lastRefresh = now;
      if (interval > PAUSE_MS || interval <= 0) return;
      refreshes[refreshCount++] = interval;
      if (refreshCount < DISPLAY_SAMPLES) return;
      refreshCount = 0;
      const seen = displayOf(percentile(refreshes, DISPLAY_SAMPLES, DISPLAY_SHARE));
      if (!known || seen === displayMs) {
        displayMs = seen;
        known = true;
        otherLooks = 0;
        return;
      }
      otherLooks = seen === otherMs ? otherLooks + 1 : 1;
      otherMs = seen;
      if (otherLooks < (seen < displayMs ? FASTER_LOOKS : SLOWER_LOOKS)) return;
      displayMs = seen;
      otherLooks = 0;
    },
    frame(now, cost, divisor) {
      const interval = now - lastFrame;
      lastFrame = now;
      if (interval > PAUSE_MS) {
        from = now;
        frames = gpuFrames = late = 0;
        return;
      }
      if (interval > displayMs * divisor * LATE_FACTOR) late++;
      if (frames < MOST_FRAMES) cpu[frames++] = cost;
    },
    gpu(ms) {
      if (gpuFrames < MOST_FRAMES) gpu[gpuFrames++] = ms;
    },
    take(now) {
      if (now - from < WINDOW_MS || frames < 10) return null;
      cpuMs = percentile(cpu, frames, COST_SHARE);
      gpuMs = percentile(gpu, gpuFrames, COST_SHARE);
      result.costMs = Math.max(cpuMs, gpuMs);
      result.displayMs = displayMs;
      result.late = late / frames;
      from = now;
      frames = gpuFrames = late = 0;
      return result;
    },
  };
}
