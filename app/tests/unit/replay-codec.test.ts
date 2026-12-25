import { describe, expect, test } from 'bun:test';
import { compress, decodeClip, decompress, encodeClip } from '../../src/replay/codec';
import { sampleTrack, subjectAt } from '../../src/replay/sample';
import { cutClip, createTimeline, type ActorSample } from '../../src/replay/timeline';
import type { Channel } from '../../src/replay/types';

const CHANNELS: Channel[] = [
  { name: 'x', step: 0.02 },
  { name: 'yaw', step: (Math.PI * 2) / 4096, angle: true },
];
const car = (x: number, yaw: number, key = 'me/car'): ActorSample => ({
  kind: 'car',
  key,
  info: 'sedan|3|',
  channels: CHANNELS,
  values: [x, yaw],
});

describe('replay codec', () => {
  const frames = Array.from({ length: 150 }, (_, i) => ({
    t: i / 15,
    actors: [car(-500 + i * 1.234, i * 0.3), car(7, 0, 't4')],
  }));
  const clip = cutClip(frames, [{ type: 'crash', t: 5 }], 15);

  test('a clip survives encoding and gzip within the channel steps', async () => {
    const packed = await compress(encodeClip(clip));
    expect(packed.gzip).toBe(true);
    const read = decodeClip(await decompress(packed.data, packed.gzip));
    expect(read.count).toBe(150);
    expect(read.events).toEqual(clip.events);
    read.tracks[0]!.frames.forEach(([x, yaw], i) => {
      expect(Math.abs(x! - (-500 + i * 1.234))).toBeLessThan(0.0101);
      expect(Math.abs(Math.sin(yaw! - i * 0.3))).toBeLessThan(0.001);
    });
    // Ten seconds of one moving and one standing car.
    expect(packed.data.length).toBeLessThan(700);
  });

  test('damaged and newer data are refused', () => {
    const bytes = encodeClip(clip);
    expect(() => decodeClip(bytes.subarray(0, bytes.length - 20))).toThrow();
    const later = bytes.slice();
    const at = new TextDecoder().decode(later.subarray(4, 30)).indexOf('"format":') + 4 + 9;
    later[at] = '9'.charCodeAt(0);
    expect(() => decodeClip(later)).toThrow('newer');
  });

  test('an actor that comes and goes has a track for every run', () => {
    const seen = cutClip(
      [
        { t: 0, actors: [car(0, 3.1)] },
        { t: 1, actors: [] },
        { t: 2, actors: [car(2, -3.1)] },
        { t: 3, actors: [car(4, -3.1)] },
      ],
      [],
      1,
    );
    expect(seen.tracks.map(t => [t.first, t.frames.length])).toEqual([
      [0, 1],
      [2, 2],
    ]);
    expect(sampleTrack(seen.tracks[1]!, 2.5)!.x).toBeCloseTo(3);
    expect(sampleTrack(seen.tracks[1]!, 1.5)).toBeNull();
    expect(subjectAt(seen, 1)).toBeNull();
  });

  test('angles are blended the short way round', () => {
    const seen = cutClip(
      [
        { t: 0, actors: [car(0, 3.1)] },
        { t: 1, actors: [car(0, -3.1)] },
      ],
      [],
      1,
    );
    expect(Math.abs(sampleTrack(seen.tracks[0]!, 0.5)!.yaw!)).toBeCloseTo(Math.PI, 2);
  });
});

describe('replay timeline', () => {
  test('cuts ten seconds before and four after an event, once', () => {
    const timeline = createTimeline(15);
    const cuts = [];
    for (let i = 0; i < 15 * 40; i++) {
      if (i === 15 * 20) timeline.event('drift', 20);
      if (i === 15 * 22) timeline.event('crash', 22);
      const done = timeline.push({ t: i / 15, actors: [car(i, 0)] });
      if (done) cuts.push(done);
    }
    expect(cuts).toHaveLength(1);
    expect(cuts[0]!.type).toBe('crash');
    expect(cuts[0]!.clip.count / 15).toBeCloseTo(16, 0);
    expect(cuts[0]!.clip.events.map(e => Math.round(e.t))).toEqual([10, 12]);
    expect(timeline.frames()).toBeLessThanOrEqual(15 * 15 + 2);
    expect(timeline.last()!.clip.count / 15).toBeCloseTo(15, 0);
  });
});
