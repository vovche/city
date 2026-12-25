// The rolling buffer of samples, and the clip cut out of it around an event.
import type { Channel, Clip, ClipEvent, EventType, Track } from './types';

export interface ActorSample {
  kind: string;
  key: string;
  info: string;
  channels: Channel[];
  values: number[];
}

export interface Frame {
  t: number;
  actors: ActorSample[];
}

export const BEFORE_S = 10;
export const AFTER_S = 4;
/** Events in a row make one clip, not longer than this, s. */
export const LONGEST_S = 25;
/** «Зберегти останні» reaches this far back, s. */
export const MANUAL_S = 15;
const KEEP_S = Math.max(BEFORE_S, MANUAL_S);
/** A longer silence is a hidden tab or a replay: the buffer starts again, s. */
const GAP_S = 1;

const WEIGHT: Record<EventType, number> = {
  arrest: 9,
  wasted: 8,
  heli: 8,
  crash: 6,
  fall: 5,
  hit: 5,
  jump: 4,
  chase: 3,
  drift: 2,
  manual: 1,
};

export interface Cut {
  clip: Clip;
  /** The weightiest event, which names the clip. */
  type: EventType;
}

export function cutClip(frames: readonly Frame[], events: ClipEvent[], hz: number): Clip {
  const tracks: Track[] = [];
  const open = new Map<string, Track>();
  frames.forEach(({ actors }, index) => {
    for (const { kind, key, info, channels, values } of actors) {
      const id = `${kind}/${key}`;
      let track = open.get(id);
      if (!track || track.info !== info || track.first + track.frames.length !== index) {
        track = { kind, key, info, channels, first: index, frames: [] };
        tracks.push(track);
        open.set(id, track);
      }
      track.frames.push(values);
    }
  });
  return { hz, count: frames.length, tracks, events };
}

export function createTimeline(hz: number) {
  let frames: Frame[] = [];
  let pending: { from: number; until: number; events: ClipEvent[] } | null = null;

  const cut = (from: number, events: ClipEvent[]): Cut | null => {
    const part = frames.filter(frame => frame.t >= from);
    if (part.length < hz) return null;
    const start = part[0]!.t;
    const shifted = events.map(({ type, t }) => ({ type, t: Math.max(0, t - start) }));
    const top = shifted.reduce((best, e) => (WEIGHT[e.type] > WEIGHT[best.type] ? e : best));
    return { clip: cutClip(part, shifted, hz), type: top.type };
  };

  const finish = (): Cut | null => {
    if (!pending) return null;
    const done = cut(pending.from, pending.events);
    pending = null;
    return done;
  };

  return {
    /** Returns the clip whose time has run out. */
    push(frame: Frame): Cut | null {
      let done: Cut | null = null;
      const last = frames.at(-1);
      if (last && frame.t - last.t > GAP_S) {
        done = finish();
        frames = [];
      }
      frames.push(frame);
      if (pending && frame.t >= pending.until) done = finish();
      const keep = Math.min(frame.t - KEEP_S, pending?.from ?? Infinity);
      while (frames.length > 0 && frames[0]!.t < keep) frames.shift();
      return done;
    },
    event(type: EventType, t: number): void {
      if (!pending) pending = { from: t - BEFORE_S, until: t + AFTER_S, events: [] };
      else pending.until = Math.min(pending.from + LONGEST_S, t + AFTER_S);
      pending.events.push({ type, t });
    },
    /** The player has left the streets: ends what is pending and forgets the rest. */
    flush(): Cut | null {
      const done = finish();
      if (done) frames = [];
      return done;
    },
    /** The last seconds as they are, whatever is pending. */
    last(): Cut | null {
      const t = frames.at(-1)?.t ?? 0;
      return cut(t - MANUAL_S, [{ type: 'manual', t }]);
    },
    frames: () => frames.length,
  };
}
