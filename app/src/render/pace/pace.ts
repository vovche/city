// The pace of the game: when a frame is due, what it costs, and what the picture gives up so that
// the next ones come in time.
import type { Engine } from '@babylonjs/core/Engines/engine';
import { createFeatureList, type FeatureList, type PaceFeature } from './features';
import { createFrameMeter } from './frame-meter';
import { createGovernor } from './governor';
import { createGpuClock } from './gpu-clock';
import { buildLadder, pixelsAt, stepAt, type LadderRung } from './ladder';
import type { MachineTier } from './machine-tier';

export interface Pace {
  readonly features: FeatureList;
  readonly tier: MachineTier;
  /** Once per refresh of the display: is a new frame due? Even gaps, by counting refreshes. */
  due(now: number): boolean;
  /** Around everything a frame does. */
  begin(): void;
  end(): void;
  /** The base resolution was set by somebody else (quality menu): puts the own one back. */
  applyPixels(): void;
  /** For the diagnostics. */
  report(): PaceReport;
  dispose(): void;
}

export interface PaceReport {
  tier: MachineTier['name'];
  level: number;
  rungs: string[];
  displayMs: number;
  divisor: number;
  cpuMs: number;
  gpuMs: number;
  gpuExact: boolean;
  /** Render pixels per CSS pixel. */
  pixels: number;
}

export interface PaceOptions {
  engine: Engine;
  gl: WebGL2RenderingContext;
  tier: MachineTier;
  /** False in benchmarks and pictures: everything stays as chosen. */
  active: boolean;
  onChange?(what: string): void;
}

/** A frame may come this share of its time after the last one without being early. */
const ON_TIME = 0.97;

export function createPace({ engine, gl, tier, active, onChange }: PaceOptions): Pace {
  const features = createFeatureList();
  const meter = createFrameMeter();
  const governor = createGovernor({ patience: tier.patience });
  const clock = active ? createGpuClock(gl, ms => meter.gpu(ms)) : null;
  const steps = new Map<PaceFeature, number>();
  let rungs: LadderRung[] = [];
  let display = 0;
  let refreshes = 0;
  let shownAt = -Infinity;
  let from = 0;
  let changed = false;

  const pixels = (): number =>
    Math.min(window.devicePixelRatio || 1, tier.pixels) * pixelsAt(rungs, governor.level);

  function applyPixels(): void {
    const level = 1 / pixels();
    if (Math.abs(engine.getHardwareScalingLevel() - level) > 1e-3)
      engine.setHardwareScalingLevel(level);
  }
  function build(): void {
    display = meter.displayMs;
    const ladder = buildLadder(features.all, display, tier.frameMs);
    rungs = ladder.rungs;
    governor.setRungs(rungs, active ? ladder.divisor : 1);
  }
  /** Before a frame: a new size empties the canvas, after a frame the player would see that. */
  function apply(): void {
    changed = false;
    applyPixels();
    for (const feature of features.all) {
      const step = stepAt(rungs, governor.level, feature);
      if ((steps.get(feature) ?? 0) === step) continue;
      steps.set(feature, step);
      feature.apply(step);
    }
  }
  features.onAdd = () => {
    build();
    changed = true;
  };
  build();

  return {
    features,
    tier,
    applyPixels,
    due(now) {
      if (!active) return true;
      meter.refresh(now);
      // Counting keeps the gaps even; the time helps when the display is slower than it seemed.
      const turn = meter.displayMs * governor.divisor * ON_TIME;
      if (++refreshes < governor.divisor && now - shownAt < turn) return false;
      refreshes = 0;
      shownAt = now;
      return true;
    },
    begin() {
      if (changed) apply();
      if (!active) return;
      from = performance.now();
      clock?.begin();
    },
    end() {
      if (!active) return;
      clock?.end();
      const now = performance.now();
      meter.frame(from, now - from, governor.divisor);
      const window = meter.take(now);
      if (!window) return;
      if (window.displayMs !== display) build();
      const before = governor.level;
      if (!governor.judge(window)) return;
      const rung = rungs[Math.min(before, governor.level)]!;
      onChange?.(`${governor.level > before ? '-' : '+'} ${rung.name}`);
      changed = true;
    },
    report: () => ({
      tier: tier.name,
      level: governor.level,
      rungs: rungs.map(({ name }) => name),
      displayMs: meter.displayMs,
      divisor: governor.divisor,
      cpuMs: meter.cpuMs,
      gpuMs: meter.gpuMs,
      gpuExact: clock?.exact ?? false,
      pixels: pixels(),
    }),
    dispose: () => clock?.dispose(),
  };
}
