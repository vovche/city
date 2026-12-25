// A clip as bytes: a JSON header, then every channel as zigzag varints of the change since the
// frame before. A standing actor costs a byte per channel and compresses to almost nothing.
// The header names the channels and their steps, so no code of the actor kinds is needed to read.
import { FORMAT, type Channel, type Clip, type ClipEvent, type Track } from './types';

const TURN = Math.PI * 2;

interface Header {
  format: number;
  hz: number;
  count: number;
  events: ClipEvent[];
  tracks: (Omit<Track, 'frames'> & { length: number })[];
}

const turnsOf = (channel: Channel): number => Math.round(TURN / channel.step);

function quantize(value: number, channel: Channel): number {
  const q = Math.round((Number.isFinite(value) ? value : 0) / channel.step);
  if (!channel.angle) return q;
  const turns = turnsOf(channel);
  return ((q % turns) + turns) % turns;
}

export function encodeClip(clip: Clip): Uint8Array {
  const header: Header = {
    format: FORMAT,
    hz: clip.hz,
    count: clip.count,
    events: clip.events,
    tracks: clip.tracks.map(({ frames, ...track }) => ({ ...track, length: frames.length })),
  };
  const json = new TextEncoder().encode(JSON.stringify(header));
  const bytes: number[] = [];
  const push = (value: number): void => {
    let v = value >= 0 ? value * 2 : -value * 2 - 1;
    while (v >= 128) {
      bytes.push((v % 128) + 128);
      v = Math.floor(v / 128);
    }
    bytes.push(v);
  };
  for (const { channels, frames } of clip.tracks) {
    // Channel after channel: like values side by side compress better.
    channels.forEach((channel, c) => {
      let last = 0;
      for (const frame of frames) {
        const q = quantize(frame[c] ?? 0, channel);
        let delta = q - last;
        if (channel.angle) {
          const turns = turnsOf(channel);
          if (delta > turns / 2) delta -= turns;
          else if (delta < -turns / 2) delta += turns;
        }
        push(delta);
        last = q;
      }
    });
  }
  const out = new Uint8Array(4 + json.length + bytes.length);
  new DataView(out.buffer).setUint32(0, json.length, true);
  out.set(json, 4);
  out.set(bytes, 4 + json.length);
  return out;
}

/** Throws on damaged data and on a format this build does not read. */
export function decodeClip(data: Uint8Array): Clip {
  const length = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + length))) as Header;
  if (header.format > FORMAT) throw new Error(`replay format ${header.format} is newer`);
  let at = 4 + length;
  const read = (): number => {
    let v = 0;
    let scale = 1;
    for (;;) {
      const byte = data[at++];
      if (byte === undefined) throw new Error('replay data ends too early');
      v += (byte % 128) * scale;
      if (byte < 128) break;
      scale *= 128;
    }
    return v % 2 === 0 ? v / 2 : -(v + 1) / 2;
  };
  const tracks = header.tracks.map(({ length: frames, ...track }): Track => {
    const rows = Array.from({ length: frames }, () => new Array<number>(track.channels.length));
    track.channels.forEach((channel, c) => {
      let last = 0;
      for (const row of rows) {
        last += read();
        if (channel.angle) last = ((last % turnsOf(channel)) + turnsOf(channel)) % turnsOf(channel);
        row[c] = last * channel.step;
      }
    });
    return { ...track, frames: rows };
  });
  return { hz: header.hz, count: header.count, events: header.events, tracks };
}

const through = async (data: Uint8Array, stream: unknown): Promise<Uint8Array> => {
  const piped = new Blob([data as BlobPart])
    .stream()
    .pipeThrough(stream as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(piped).arrayBuffer());
};

/** Gzip where the browser has it (Safari from 16.4); otherwise the bytes stay as they are. */
export async function compress(data: Uint8Array): Promise<{ data: Uint8Array; gzip: boolean }> {
  if (typeof CompressionStream === 'undefined') return { data, gzip: false };
  return { data: await through(data, new CompressionStream('gzip')), gzip: true };
}

export async function decompress(data: Uint8Array, gzip: boolean): Promise<Uint8Array> {
  return gzip ? through(data, new DecompressionStream('gzip')) : data;
}
