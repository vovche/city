import { describe, expect, test } from 'bun:test';
import {
  attackOf,
  hockey,
  hockeyClock,
  hockeyTime,
  RINK,
  type HockeyInfo,
  type IceMove,
  type PuckSpot,
} from '../../src/game/hockey';
import { hockeyRota } from '../../src/game/hockey-rota';
import { onRink } from '../../src/render/hockey/rink-shape';

const asset = (name: string) => Bun.file(new URL(`../../public/hockey/${name}`, import.meta.url));
const info: HockeyInfo = await asset('match.json').json();
const match = hockey(
  await asset('skaters.bin').arrayBuffer(),
  await asset('puck.bin').arrayBuffer(),
  info,
);
const move: IceMove = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, ax: 0, az: 0 };
const puck: PuckSpot = { x: 0, y: 0, z: 0, owner: -1, seen: false };
const rows = info.people.map((_, row) => row);
const playing = (t: number): boolean => hockeyClock(info, t).kind === 'play';

describe('the recorded hockey match', () => {
  test('has two teams, two goalkeepers and four officials, and no names', () => {
    const count = (team: number) => info.people.filter(p => p.team === team).length;
    expect([count(0), count(1), count(2)]).toEqual([19, 19, 4]);
    expect(info.people.filter(p => p.goalie).map(p => p.team)).toEqual([0, 1]);
    expect(Object.keys(info.people[0]!).sort()).toEqual(['goalie', 'left', 'number', 'team']);
  });

  test('ends 3:2 after three periods of twenty minutes, before the next one starts', () => {
    expect(hockeyClock(info, 0)).toMatchObject({ period: 1, text: '00:00', score: [0, 0] });
    const { t } = hockeyTime(5399_000, info);
    expect(hockeyClock(info, t)).toMatchObject({ period: 3, text: '20:00', score: [3, 2] });
    expect(hockeyTime(5399_000, info).over).toBeTrue();
    expect(hockeyTime(5400_000, info)).toEqual({ t: 0, over: false });
    // The clock of a period never goes back.
    let before = -1;
    for (const [from, period, played] of info.clock) {
      const at = (period - 1) * 1200 + played;
      expect(at).toBeGreaterThanOrEqual(before);
      expect(from).toBeGreaterThanOrEqual(0);
      before = at;
    }
  });

  test('keeps everybody on the ice or at the bench, and nobody runs like a car', () => {
    for (let t = 45; t < 5100; t += 7.3) {
      match.seek(t);
      const on = rows.filter(row => match.onIce(row));
      for (const team of [0, 1]) {
        const skaters = on.filter(row => info.people[row]!.team === team && !info.people[row]!.goalie); // prettier-ignore
        // Two lines may be on the ice while they change.
        if (playing(t)) expect(skaters.length).toBeGreaterThanOrEqual(3);
        expect(skaters.length).toBeLessThanOrEqual(11);
      }
      for (const row of on) {
        match.move(row, t, move);
        expect(onRink(move.x, move.z, 0.1) || move.z > RINK.halfZ - 0.5).toBeTrue();
        expect(Math.hypot(move.vx, move.vz)).toBeLessThan(13);
      }
    }
  });

  test('every goal is in the net of the other team', () => {
    expect(info.goals.map(g => g.team)).toEqual([0, 1, 1, 0, 0]);
    for (const { t, team } of info.goals) {
      const attack = attackOf(team, hockeyClock(info, t).period);
      let inside = false;
      for (let at = t - 0.2; at < t + 1; at += 1 / 30) {
        match.puck(at, puck);
        const deep = puck.x * attack - RINK.goalX;
        inside ||= deep > 0 && deep < RINK.deep && Math.abs(puck.z) < RINK.mouth && puck.y < RINK.crossbar; // prettier-ignore
      }
      expect(inside).toBeTrue();
    }
  });
});

describe('who is where beside the play', () => {
  const rota = hockeyRota(info, (row, t) => {
    match.seek(t);
    return match.onIce(row);
  });
  const posts = (t: number) => rows.map(row => rota.post(row, t));

  test('before the match and in the breaks everybody is in the cabins', () => {
    expect(posts(0).every(post => post === 'cabin')).toBeTrue();
    for (const [from, , , , kind] of info.clock)
      if (kind === 'break') expect(posts(from + 60).every(post => post === 'cabin')).toBeTrue();
    expect(posts(5300).every(post => post === 'cabin')).toBeTrue();
  });

  test('while the play goes on a team is on the ice, on the bench and in the penalty box', () => {
    const [row, from, to] = info.boxes[0]!;
    expect(rota.post(row, (from + to) / 2)).toBe('box');
    for (let t = 60; t < 5100; t += 31) {
      if (!playing(t)) continue;
      const now = posts(t);
      expect(now).not.toContain('cabin');
      expect(now.filter(post => post === 'bench').length).toBeGreaterThan(18);
    }
  });

  test('who is called to the ice is on the way a little before', () => {
    let calls = 0;
    for (let t = 60; t < 600; t += 0.5)
      for (const row of rows)
        if (rota.post(row, t) === 'bench' && rota.called(row, t)) {
          calls++;
          expect(rota.post(row, t + 3.2)).toBe('ice');
        }
    expect(calls).toBeGreaterThan(20);
  });
});
