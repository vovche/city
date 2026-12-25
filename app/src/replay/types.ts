// Shared shapes of a replay: what is recorded, and what is stored about a clip.

/** Format of the encoded clip. Raise it only for a change the decoder cannot read by itself. */
export const FORMAT = 1;
/** Oldest format this build still plays. */
export const OLDEST_FORMAT = 1;
/** Samples per second. */
export const SAMPLE_HZ = 15;

export interface Channel {
  name: string;
  /** Resolution of the stored integer: metres, radians or a plain ratio. */
  step: number;
  /** An angle in radians: deltas take the short way round. */
  angle?: boolean;
}

/** One actor over an unbroken run of frames. */
export interface Track {
  kind: string;
  key: string;
  /** What the kind needs to build the stand-in again; never changes within a track. */
  info: string;
  channels: Channel[];
  /** Index of the first frame. */
  first: number;
  /** One array per frame, in channel order. */
  frames: number[][];
}

export type EventType =
  'arrest' | 'wasted' | 'heli' | 'crash' | 'fall' | 'hit' | 'jump' | 'chase' | 'drift' | 'manual';

export interface ClipEvent {
  type: EventType;
  /** Seconds from the start of the clip. */
  t: number;
}

export interface Clip {
  hz: number;
  /** Number of frames. */
  count: number;
  tracks: Track[];
  events: ClipEvent[];
}

/** A point of the subject's way, to tell whether a rebuilt map still fits: x, z, ground. */
export type PathPoint = [number, number, number];

export interface ClipMeta {
  id: string;
  title: string;
  /** ms since the epoch. */
  created: number;
  starred: boolean;
  /** Stored bytes. */
  size: number;
  seconds: number;
  format: number;
  /** The map it was recorded on (hash of world.json); '' when it could not be told. */
  map: string;
  /** The newer map it has been checked against, and whether it fits there. */
  checked?: { map: string; fits: boolean };
  gzip: boolean;
  path: PathPoint[];
}
