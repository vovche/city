// Reading a clip between its samples.
import type { Clip, Track } from './types';

const TURN = Math.PI * 2;

/** Values by channel name at fractional frame `at`, or null outside the track. `out` is reused. */
export function sampleTrack(
  track: Track,
  at: number,
  out: Record<string, number> = {},
): Record<string, number> | null {
  const local = at - track.first;
  if (local < 0 || local > track.frames.length - 0.001) return null;
  const i = Math.floor(local);
  const a = track.frames[i]!;
  const b = track.frames[Math.min(i + 1, track.frames.length - 1)]!;
  const k = local - i;
  track.channels.forEach(({ name, angle }, c) => {
    let delta = b[c]! - a[c]!;
    if (angle) delta = Math.atan2(Math.sin(delta % TURN), Math.cos(delta % TURN));
    out[name] = a[c]! + delta * k;
  });
  return out;
}

/** The player's position at a frame: the track whose key starts with `me/`. */
export function subjectAt(
  clip: Clip,
  at: number,
): { track: Track; values: Record<string, number> } | null {
  for (const track of clip.tracks) {
    if (!track.key.startsWith('me/')) continue;
    const values = sampleTrack(track, at);
    if (values) return { track, values };
  }
  return null;
}
