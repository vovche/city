// Watches the running game for the anonymous statistics (stats/): where the player is, what they do
// and what goes wrong. It only looks: what cannot be seen from here calls `s.stats` itself.
import { createDetector } from '../replay/detect';
import type { EventType } from '../replay/types';
import { pageStats, type PageStats } from '../stats/browser';
import { createStats, type Stats, type StatsSample } from '../stats/stats';
import { signalsOf } from './replay-recorder';
import type { KeyboardOwner, Session } from './session';
import { cityPose } from './travel';

/** Moments are looked for this often, s. */
const LOOK_EVERY_S = 0.1;
/** Without a movement for this long the player is away, s. */
const IDLE_S = 10;
/** Slower than this is standing, m/s. */
const STILL_MPS = 0.2;
/** Panels that mean the player tries something. */
const PANELS: readonly (readonly [KeyboardOwner, string])[] = [
  ['shop', 'shop'],
  ['quiz', 'quiz'],
  ['quest', 'quest'],
  ['appearance', 'look'],
];
/** Names that already mean something else in the report: a mode and a lost session. */
const MOMENTS: Partial<Record<EventType, string>> = { heli: 'heli-crash', crash: 'bang' };

export interface PlayStats extends Pick<Stats, 'deed' | 'rescued' | 'stuck' | 'setOn' | 'error'> {
  /** Once a frame. `asks`: the player presses to move. */
  frame(dt: number, asks: boolean): void;
  /** The town can be played. */
  ready(): void;
}

function modeOf(s: Session): string {
  if (s.heliActive) return 'heli';
  if (s.driveActive) return 'car';
  if (!s.walk) return 'fly';
  if (s.site) return 'phase' in s.site ? 'boat' : 'site';
  if (s.gliding) return 'glider';
  return s.rides?.riding() ? 'ride' : 'foot';
}

/** Null where nothing is counted: no server, a robot, a local page, the map editor. */
export function createPlayStats(
  s: Session,
  options: PageStats | null = pageStats(),
): PlayStats | null {
  if (!options || s.params.mode === 'build') return null;
  const { build, device } = options;
  const stats = createStats({
    ...options,
    about: () => ({ build, device, map: s.worldSource?.hash ?? '', quality: s.quality.get() }),
  });
  const detector = createDetector();
  const open = new Set<KeyboardOwner>();
  const sample: StatsSample = {
    ...{ mode: 'foot', x: 0, y: 0, z: 0 },
    ...{ ground: null, active: false, pushing: false },
  };
  let playing = false;
  let clock = 0;
  let look = 0;
  let idle = 0;
  let replaying = false;
  let shaderErrors = 0;

  /** Where the player is in the town; inside a building the door they came through. */
  const place = (dt: number, asks: boolean): void => {
    const mode = modeOf(s);
    const at = mode === 'site' ? null : mode === 'boat' ? s.current : cityPose(s);
    const { x, y, z } = at ?? sample;
    const moved = Math.hypot(x - sample.x, y - sample.y, z - sample.z) > STILL_MPS * dt;
    const free = !s.stage && !s.impacts.kind() && !s.law?.detained() && !s.keyboardOwned();
    idle = moved || (asks && s.walk) || s.stage ? 0 : idle + dt;
    const onGround = mode === 'car' || mode === 'foot' || mode === 'ride';
    Object.assign(sample, { mode, x, y, z, active: idle < IDLE_S && !replaying });
    // The land itself: a bridge overhead is no ground the player has fallen through.
    sample.ground = onGround && s.collision ? s.collision.heightAt(x, z) : null;
    sample.pushing = asks && free && onGround && !replaying;
  };

  const lookForDeeds = (): void => {
    for (const [owner, name] of PANELS) {
      if (!s.owns(owner)) open.delete(owner);
      else if (!open.has(owner)) {
        open.add(owner);
        stats.deed(name);
      }
    }
    const errors = s.shaderErrors();
    for (; shaderErrors < errors; shaderErrors++) stats.error('shader');
    if (replaying || s.site || !s.walk) return;
    const now = signalsOf(s);
    if (now.mode === 'other') return;
    for (const type of detector.step(now, clock)) {
      stats.deed(MOMENTS[type] ?? type);
    }
  };

  const onScriptError = (): void => stats.error('script');
  const onLost = (): void => stats.error('gpu-lost');
  const onVisibility = (): void => (document.hidden ? stats.leave(false) : stats.back());
  addEventListener('error', onScriptError);
  addEventListener('unhandledrejection', onScriptError);
  // From above: the canvas itself stops this event (restart.ts).
  addEventListener('webglcontextlost', onLost, { capture: true });
  document.addEventListener('visibilitychange', onVisibility);
  s.onDispose(() => {
    removeEventListener('error', onScriptError);
    removeEventListener('unhandledrejection', onScriptError);
    removeEventListener('webglcontextlost', onLost, { capture: true });
    document.removeEventListener('visibilitychange', onVisibility);
    stats.leave(true);
  });

  return {
    ...stats,
    ready() {
      playing = true;
      stats.ready(performance.now() / 1000);
    },
    frame(dt, asks) {
      if (!playing || !(dt > 0)) return;
      const playback = s.replays?.playing ?? false;
      if (playback && !replaying) stats.deed('replay');
      replaying = playback;
      place(dt, asks);
      stats.update(dt, sample);
      clock += dt;
      if ((look -= dt) > 0) return;
      look = LOOK_EVERY_S;
      lookForDeeds();
    },
  };
}
