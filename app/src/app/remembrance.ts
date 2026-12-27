import type { AudioEngine } from '../audio/engine';
import { createMetronome, METRONOME_AHEAD_MS } from '../audio/metronome';
import { MINUTE_MS, remembranceStart } from '../calendar/remembrance';
import { showRemembrance } from '../ui/remembrance';

/** One frame reads the same Kyiv minute for the sound, the notice and the simulation. */
export function createRemembrance(audio: AudioEngine, show = showRemembrance) {
  const beat = createMetronome(audio);
  let notice: ReturnType<typeof show> | null = null;
  let remaining = 0;
  const dispose = () => {
    if (!notice) return;
    notice.dispose();
    notice = null;
    remaining = 0;
    audio.setWorldMuted(false);
  };
  return {
    update(nowMs: number): boolean {
      const startMs = remembranceStart(nowMs, METRONOME_AHEAD_MS);
      if (startMs === null) {
        dispose();
        return false;
      }
      const endMs = startMs + MINUTE_MS;
      // Prepare the first click just like the other 59, even across a slow frame.
      beat(nowMs, endMs);
      if (nowMs < startMs) return false;
      if (!notice) {
        audio.setWorldMuted(true);
        notice = show();
      }
      const left = Math.ceil((endMs - nowMs) / 1000);
      if (remaining !== left) notice.setSeconds(left);
      remaining = left;
      return true;
    },
    dispose,
  };
}
