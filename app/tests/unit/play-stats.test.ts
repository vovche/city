import { afterEach, expect, test } from 'bun:test';
import { createPlayStats } from '../../src/app/play-stats';
import type { Session } from '../../src/app/session';
import { STATS_URL } from '../../src/stats/address';
import { parsePacket, type Packet } from '../../src/stats/packet';

const listeners = new EventTarget();
const globals = globalThis as unknown as Record<string, unknown>;
const known = new Map(
  ['document', 'addEventListener', 'removeEventListener'].map(name => [name, globals[name]]),
);
afterEach(() => known.forEach((value, name) => void (globals[name] = value)));

/** A player on foot at (x, 0); what the game changes is changed in `s`. */
function world() {
  globals.document = Object.assign(new EventTarget(), { hidden: false });
  globals.addEventListener = listeners.addEventListener.bind(listeners);
  globals.removeEventListener = listeners.removeEventListener.bind(listeners);
  const sent: Packet[] = [];
  const owned = new Set<string>();
  const leave: (() => void)[] = [];
  const s = {
    params: { mode: 'drive' },
    current: { x: 0, y: 0, z: 0, yaw: 0, grounded: true },
    walk: true,
    site: null as unknown,
    stage: null as unknown,
    replays: { playing: false },
    quality: { get: () => 'high' },
    worldSource: { hash: 'abc' },
    collision: { heightAt: () => 0, walkHeight: () => 0 },
    surfaceIndex: { heightAt: () => 0 },
    impacts: { kind: () => null as string | null },
    input: { getLook: () => ({ yaw: 0, pitch: 0 }) },
    shaderErrors: () => 0,
    onFoot: () => s.site === null,
    owns: (owner: string) => owned.has(owner),
    keyboardOwned: () => owned.size > 0,
    onDispose: (done: () => void) => leave.push(done),
  };
  const stats = createPlayStats(s as unknown as Session, {
    ...{ url: 'https://stats.example/api/stats', storage: null, tab: 'a', on: true },
    ...{ build: 'v1', device: 'desk' as const, random: () => 0.5 },
    // Through the text: only what the server accepts counts.
    send: async packet => void sent.push(parsePacket(JSON.stringify(packet))!),
  })!;
  const play = (seconds: number, asks: boolean, mps = 0): void => {
    for (let i = 0; i < seconds * 20; i++) {
      s.current.x += mps / 20;
      stats.frame(0.05, asks);
    }
  };
  const packet = () => {
    play(320, false);
    const last = sent.at(-1);
    if (!last || last.kind === 'open') throw new Error('no packet');
    return last.tally;
  };
  return { s, stats, owned, play, packet, leave, sent };
}

test('there is no server yet: nothing is counted', () => {
  expect(STATS_URL).toBe('');
  expect(createPlayStats({ params: { mode: 'drive' } } as unknown as Session)).toBeNull();
});

test('walking counts, standing about does not, and a wall is a trouble', () => {
  const { stats, play, packet } = world();
  play(20, true, 2); // still under the loading screen
  stats.ready();
  play(30, true, 2);
  play(8, true);
  const tally = packet();
  expect(tally.modes.foot).toBeGreaterThanOrEqual(46);
  expect(tally.modes.foot).toBeLessThanOrEqual(50);
  expect(tally.stuck).toEqual([[100, 0, 'push', 1]]);
});

test('panels, replays, knockouts and errors are told once each', () => {
  const { s, stats, owned, play, packet } = world();
  stats.ready();
  owned.add('shop');
  play(2, true);
  owned.clear();
  play(1, false);
  s.replays.playing = true;
  play(8, true);
  s.replays.playing = false;
  s.impacts.kind = () => 'beaten';
  play(8, true);
  s.impacts.kind = () => null;
  listeners.dispatchEvent(new Event('error'));
  s.shaderErrors = () => 2;
  const tally = packet();
  expect(tally.deeds).toEqual({ shop: 1, replay: 1, wasted: 1 });
  expect(tally.errors).toEqual({ shader: 2, script: 1 });
  expect(tally.stuck).toEqual([]);
});

test('a building is one place: its door, however far the rooms lie', () => {
  const { s, stats, play, packet } = world();
  stats.ready();
  play(10, true, 1);
  s.site = {};
  s.current = { ...s.current, x: 9000 };
  play(20, true, 1);
  const tally = packet();
  expect(Object.keys(tally.modes).sort()).toEqual(['foot', 'site']);
  expect(new Set(tally.cells.map(([cell]) => cell)).size).toBe(1);
  expect(tally.stuck).toEqual([]);
});

test('leaving the page takes the listeners away', () => {
  const { stats, play, packet, leave } = world();
  stats.ready();
  leave.forEach(done => done());
  listeners.dispatchEvent(new Event('error'));
  play(1, true, 2);
  expect(packet().errors).toEqual({});
});
