// Samples the running game into the rolling buffer and notices the moments worth keeping.
import { createDetector, type Signals } from '../replay/detect';
import { actorKinds } from '../replay/kinds';
import { createTimeline, type ActorSample, type Cut, type Frame } from '../replay/timeline';
import { SAMPLE_HZ } from '../replay/types';
import type { Session } from './session';

const STEP_S = 1 / SAMPLE_HZ;
/** A longer frame counts as this much, s. */
const LONGEST_FRAME_S = 0.25;

export interface RecorderStats {
  samples: number;
  meanMs: number;
  maxMs: number;
  actors: number;
}

export interface Recorder {
  /** Once a frame while the game is played; returns a clip that is complete. */
  update(dt: number): Cut | null;
  last(): Cut | null;
  stats(): RecorderStats;
}

function groundAt(s: Session, x: number, z: number): number {
  const drawn = s.surfaceIndex.heightAt(x, z) ?? -Infinity;
  return Math.max(drawn, s.collision?.walkHeight(x, z) ?? -Infinity);
}

export function signalsOf(s: Session): Signals {
  const car = s.driveActive ? s.drive : null;
  const heli = s.heliActive ? s.helicopter : null;
  const walker = s.onFoot() ? s.current : null;
  const at = heli?.pose() ?? car?.pose() ?? walker ?? { x: 0, y: 0, z: 0 };
  const motion = car?.motion();
  return {
    mode: heli ? 'heli' : car ? 'car' : walker ? 'foot' : 'other',
    x: at.x,
    y: at.y,
    z: at.z,
    speed: motion?.travel ?? 0,
    slide: motion?.slide ?? 0,
    // Cars leave the ground only in the arcade mode; elsewhere a height is a bridge or a kerb.
    height: car && s.stuntsOn ? at.y - groundAt(s, at.x, at.z) : 0,
    grounded: walker?.grounded ?? true,
    impact: s.impacts.kind(),
    wrecked: !!heli?.wrecked,
    detained: s.law?.detained() ?? false,
    stars: s.law?.stars() ?? 0,
  };
}

export function createRecorder(s: Session): Recorder {
  const timeline = createTimeline(SAMPLE_HZ);
  const detector = createDetector();
  let clock = 0;
  let owed = 0;
  let samples = 0;
  let spentMs = 0;
  let maxMs = 0;
  let actorCount = 0;

  const capture = (around: { x: number; z: number }): Frame => {
    const actors: ActorSample[] = [];
    for (const { kind, channels, capture: take } of actorKinds())
      take(s, around, (key, info, values) => actors.push({ kind, key, info, channels, values }));
    actorCount = actors.length;
    return { t: clock, actors };
  };

  return {
    update(dt) {
      // A panel is open or a scene of the free camera: nothing of the player to keep.
      if (s.editor || !s.walk || s.site || s.intakeActive) return timeline.flush();
      if (s.keyboardOwned()) return null;
      const step = Math.min(LONGEST_FRAME_S, Math.max(0, dt));
      clock += step;
      owed += step;
      if (owed < STEP_S) return null;
      owed %= STEP_S;
      const started = performance.now();
      const now = signalsOf(s);
      if (now.mode === 'other') return null;
      for (const type of detector.step(now, clock)) timeline.event(type, clock);
      const done = timeline.push(capture(now));
      const ms = performance.now() - started;
      samples++;
      spentMs += ms;
      maxMs = Math.max(maxMs, ms);
      return done;
    },
    last: () => timeline.last(),
    stats: () => ({ samples, meanMs: samples ? spentMs / samples : 0, maxMs, actors: actorCount }),
  };
}
