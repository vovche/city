export interface TraceEvent {
  kind: 'tile' | 'probe' | 'gl';
  name: string;
  start: number;
  end?: number;
  clock?: 'sync' | 'wall';
  tile?: number;
  id?: string;
  variant?: string;
  type?: string;
  texture?: number | null;
  flag?: number;
  face?: number;
  meshes?: number;
  rawBytes?: number;
  replyBytes?: number;
  workerCorrectionMs?: number;
  workerTimingError?: 'missing' | 'nonfinite' | 'nonmonotone' | 'tooLong' | 'skew';
  // Translated worker edge minus the corresponding page edge, before correction.
  workerStartDeltaMs?: number;
  workerEndDeltaMs?: number;
  materials?: number;
  previous?: string;
  error?: string;
}

export function tileFailure(events: readonly TraceEvent[]) {
  if (events.some(event => event.kind === 'tile' && event.name === 'importError'))
    return 'Tile import errors';
  if (events.some(event => event.kind === 'tile' && event.name === 'error'))
    return 'Tile preparation errors';
  for (const [index, event] of events.entries()) {
    if (event.kind !== 'tile' || event.name !== 'noTile') continue;
    const recovered = events.some(
      (retry, i) =>
        i > index &&
        retry.kind === 'tile' &&
        retry.name === 'ready' &&
        event.id !== undefined &&
        event.variant !== undefined &&
        retry.id === event.id &&
        retry.variant === event.variant,
    );
    if (!recovered) return 'Unrecovered tile loads';
  }
  return null;
}

export interface TraceFrame {
  t: number;
  renderMs: number;
  pose: { x: number; y: number; z: number; yaw: number; speed: number };
}

export function frameStats(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1] ?? null;
  return {
    count: sorted.length,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    max: sorted.at(-1) ?? null,
    over30fpsBudget: sorted.filter(ms => ms > 1000 / 30).length,
    over50: sorted.filter(ms => ms > 50).length,
    over100: sorted.filter(ms => ms > 100).length,
  };
}

// Each delta owns (previous.t, frame.t]. Labels describe the input during that interval.
export function attributeFrames(
  frames: readonly TraceFrame[],
  events: readonly TraceEvent[],
  brakeAt: number | null,
  stoppedAt: number | null,
) {
  return frames.slice(1).map((frame, idx) => {
    const from = frames[idx]!.t;
    const eventIndices: number[] = [];
    events.forEach((event, index) => {
      const intersects =
        event.end === undefined || event.end === event.start
          ? event.start > from && event.start <= frame.t
          : event.start < frame.t && event.end > from;
      if (intersects) eventIndices.push(index);
    });
    return {
      ...frame,
      dt: frame.t - from,
      phase: brakeAt !== null && from >= brakeAt ? 'brake-stop' : 'drive',
      motion:
        stoppedAt !== null && from >= stoppedAt
          ? 'stopped'
          : brakeAt !== null && from >= brakeAt
            ? 'braking'
            : 'driving',
      eventIndices,
    } as const;
  });
}
