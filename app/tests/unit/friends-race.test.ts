import { describe, expect, test } from 'bun:test';
import { NETWORK } from '../../src/bus/network';
import { createPath } from '../../src/bus/path';
import {
  COUNTDOWN_MS,
  createRaceState,
  decodeRacePhrase,
  encodeRacePhrase,
  formatRaceTime,
  RACE_CANCEL,
  RACE_CP_BASE,
  RACE_DNF,
  RACE_FINISH,
  RACE_START_BASE,
  type RaceCommand,
} from '../../src/friends/race-logic';
import {
  buildTrackCheckpoints,
  defaultTrackIndex,
  RACE_TRACKS,
} from '../../src/friends/race-tracks';

describe('race-tracks', () => {
  test('all 4 tracks exist in NETWORK.routes and build finite checkpoints', () => {
    expect(RACE_TRACKS).toHaveLength(4);
    const routesById = new Map(NETWORK.routes.map(r => [r.id, r]));

    for (const [index, track] of RACE_TRACKS.entries()) {
      expect(track.id).toBe(index);
      const route = routesById.get(track.routeId);
      expect(route).toBeDefined();
      const routeLength = createPath(route!.points).length;

      const { points, lengthM } = buildTrackCheckpoints(track);
      const expectedStart = Math.max(0, Math.min(routeLength, track.sStart));
      const expectedEnd = Math.max(expectedStart, Math.min(routeLength, track.sEnd));

      expect(points).toHaveLength(track.checkpoints);
      expect(lengthM).toBeGreaterThan(0);
      expect(lengthM).toBeCloseTo(expectedEnd - expectedStart, 5);
      expect(points[0]!.s).toBeCloseTo(expectedStart, 5);
      expect(points[points.length - 1]!.s).toBeCloseTo(expectedEnd, 5);

      for (let i = 0; i < points.length; i++) {
        const pt = points[i]!;
        expect(Number.isFinite(pt.x)).toBeTrue();
        expect(Number.isFinite(pt.z)).toBeTrue();
        expect(Number.isFinite(pt.yaw)).toBeTrue();
        expect(Number.isFinite(pt.s)).toBeTrue();
        if (i > 0) {
          expect(pt.s).toBeGreaterThan(points[i - 1]!.s);
        }
      }
    }
  });

  test('clamps out-of-range sStart/sEnd cleanly', () => {
    const track = RACE_TRACKS[0]!;
    const { points, lengthM } = buildTrackCheckpoints({
      ...track,
      sStart: -100,
      sEnd: 999999,
      checkpoints: 4,
    });
    expect(points).toHaveLength(4);
    expect(points[0]!.s).toBe(0);
    expect(lengthM).toBeGreaterThan(track.sEnd - track.sStart);
    expect(points[3]!.s).toBeCloseTo(lengthM, 5);
  });

  test('defaultTrackIndex handles positive, negative, zero, and fractional seeds', () => {
    expect(defaultTrackIndex(0)).toBe(0);
    expect(defaultTrackIndex(5)).toBe(1);
    expect(defaultTrackIndex(-3)).toBe(3);
    expect(defaultTrackIndex(-6.9)).toBe(2);
    expect(defaultTrackIndex(-0.4)).toBe(0);
  });
});

describe('race phrase codec and formatting', () => {
  test('round-trips all valid RaceCommand values', () => {
    const commands: RaceCommand[] = [
      { kind: 'start', track: 0 },
      { kind: 'start', track: 3 },
      { kind: 'cancel' },
      { kind: 'checkpoint', cp: 0 },
      { kind: 'checkpoint', cp: 19 },
      { kind: 'finish' },
      { kind: 'dnf' },
    ];
    for (const cmd of commands) {
      expect(decodeRacePhrase(encodeRacePhrase(cmd))).toEqual(cmd);
    }

    expect(RACE_START_BASE).toBe(20);
    expect(RACE_CANCEL).toBe(24);
    expect(RACE_CP_BASE).toBe(30);
    expect(RACE_FINISH).toBe(50);
    expect(RACE_DNF).toBe(51);
  });

  test('rejects reserved, gap, out-of-range, and non-integer values', () => {
    for (let n = 0; n <= 19; n++) expect(decodeRacePhrase(n)).toBeNull();
    for (let n = 25; n <= 29; n++) expect(decodeRacePhrase(n)).toBeNull();
    expect(decodeRacePhrase(-1)).toBeNull();
    expect(decodeRacePhrase(52)).toBeNull();
    expect(decodeRacePhrase(100)).toBeNull();
    expect(decodeRacePhrase(20.5)).toBeNull();
    expect(decodeRacePhrase(31.2)).toBeNull();
    expect(decodeRacePhrase(Number.NaN)).toBeNull();
    expect(decodeRacePhrase(Number.POSITIVE_INFINITY)).toBeNull();
  });

  test('rejects encoding invalid track or checkpoint indices', () => {
    expect(() => encodeRacePhrase({ kind: 'start', track: -1 })).toThrow();
    expect(() => encodeRacePhrase({ kind: 'start', track: 4 })).toThrow();
    expect(() => encodeRacePhrase({ kind: 'checkpoint', cp: -1 })).toThrow();
    expect(() => encodeRacePhrase({ kind: 'checkpoint', cp: 20 })).toThrow();
  });

  test('formats race times clamped at >= 0', () => {
    expect(formatRaceTime(-500)).toBe('0:00.0');
    expect(formatRaceTime(0)).toBe('0:00.0');
    expect(formatRaceTime(8500)).toBe('0:08.5');
    expect(formatRaceTime(64200)).toBe('1:04.2');
    expect(formatRaceTime(59999)).toBe('0:59.9');
    expect(formatRaceTime(60000)).toBe('1:00.0');
    expect(formatRaceTime(Number.NaN)).toBe('0:00.0');
  });
});

describe('createRaceState', () => {
  test('ignores commands while idle and invalid start track', () => {
    const race = createRaceState();
    expect(race.phase(0)).toBe('idle');
    expect(race.apply(0, 1000, { kind: 'checkpoint', cp: 0 }, [0])).toBeFalse();
    expect(race.apply(0, 1000, { kind: 'finish' }, [0])).toBeFalse();
    expect(race.apply(0, 1000, { kind: 'dnf' }, [0])).toBeFalse();
    expect(race.apply(0, 1000, { kind: 'cancel' }, [0])).toBeFalse();
    expect(race.apply(0, 1000, { kind: 'start', track: 99 }, [0])).toBeFalse();
    expect(race.snapshot().phase).toBe('idle');
  });

  test('runs full race lifecycle with countdown, monotonic checkpoints, finish, dnf, prune, cancel', () => {
    const race = createRaceState();
    const t0 = 10_000;
    const goAt = t0 + COUNTDOWN_MS;
    const totalCp = RACE_TRACKS[0]!.checkpoints; // 8

    expect(race.apply(1, t0, { kind: 'start', track: 0 }, [1, 2, 3])).toBeTrue();
    expect(race.snapshot()).toEqual({
      phase: 'countdown',
      trackIndex: 0,
      startedBy: 1,
      goAt,
      totalCp,
    });
    expect(race.phase(goAt - 1)).toBe('countdown');

    // Reject checkpoints/finish before goAt.
    expect(race.apply(1, goAt - 1, { kind: 'checkpoint', cp: 0 }, [1, 2, 3])).toBeFalse();
    expect(race.apply(1, goAt - 1, { kind: 'finish' }, [1, 2, 3])).toBeFalse();

    // Unknown late-joiner ignored.
    expect(race.apply(99, goAt, { kind: 'checkpoint', cp: 0 }, [1, 2, 3, 99])).toBeFalse();
    expect(race.progress(99)).toBeNull();

    // Transition to running at goAt.
    expect(race.phase(goAt)).toBe('running');

    // Reject out-of-order checkpoint and early finish.
    expect(race.apply(1, goAt + 100, { kind: 'checkpoint', cp: 1 }, [1, 2, 3])).toBeFalse();
    expect(race.apply(1, goAt + 100, { kind: 'finish' }, [1, 2, 3])).toBeFalse();

    // Player 1 hits CP 0..6; reject duplicate and last-gate checkpoint.
    expect(race.apply(1, goAt + 500, { kind: 'checkpoint', cp: 0 }, [1, 2, 3])).toBeTrue();
    expect(race.apply(1, goAt + 600, { kind: 'checkpoint', cp: 0 }, [1, 2, 3])).toBeFalse();
    for (let cp = 1; cp < totalCp - 1; cp++) {
      expect(race.apply(1, goAt + 500 + cp * 1000, { kind: 'checkpoint', cp }, [1, 2, 3])).toBe(
        true,
      );
    }
    expect(race.apply(1, goAt + 8000, { kind: 'checkpoint', cp: totalCp - 1 }, [1, 2, 3])).toBe(
      false,
    );

    // Player 2 gets to CP 1, player 3 DNF's.
    expect(race.apply(2, goAt + 400, { kind: 'checkpoint', cp: 0 }, [1, 2, 3])).toBeTrue();
    expect(race.apply(2, goAt + 2000, { kind: 'checkpoint', cp: 1 }, [1, 2, 3])).toBeTrue();
    expect(race.apply(3, goAt + 1500, { kind: 'dnf' }, [1, 2, 3])).toBeTrue();
    expect(race.apply(3, goAt + 1600, { kind: 'dnf' }, [1, 2, 3])).toBeFalse();
    expect(race.apply(3, goAt + 1700, { kind: 'checkpoint', cp: 0 }, [1, 2, 3])).toBeFalse();

    // Player 1 finishes -> still running because player 2 is active.
    expect(race.apply(1, goAt + 12_300, { kind: 'finish' }, [1, 2, 3])).toBeTrue();
    expect(race.apply(1, goAt + 12_400, { kind: 'finish' }, [1, 2, 3])).toBeFalse();
    expect(race.apply(1, goAt + 12_500, { kind: 'dnf' }, [1, 2, 3])).toBeFalse();
    expect(race.phase(goAt + 12_500)).toBe('running');

    expect(race.standings().map(s => [s.id, s.nextCp, s.finishMs, s.dnf, s.left])).toEqual([
      [1, totalCp, 12_300, false, false],
      [2, 2, null, false, false],
      [3, 0, null, true, false],
    ]);

    // Prune drops unfinished player 2 and DNF player 3, keeps finisher player 1 marked left.
    race.prune(new Set([]));
    expect(race.standings()).toEqual([
      { id: 1, nextCp: totalCp, totalCp, finishMs: 12_300, dnf: false, left: true },
    ]);

    // Cancel resets back to idle.
    expect(race.apply(1, goAt + 13_000, { kind: 'cancel' }, [])).toBeTrue();
    expect(race.snapshot().phase).toBe('idle');
    expect(race.standings()).toEqual([]);
  });

  test('transitions to finished when all active players finish or dnf and sorts standings', () => {
    const race = createRaceState();
    const goAt = 5000 + COUNTDOWN_MS;
    const totalCp = RACE_TRACKS[1]!.checkpoints; // 12

    race.apply(0, 5000, { kind: 'start', track: 1 }, [10, 20, 30, 40]);

    // Active tie-breaking: nextCp desc, then lastCpAt asc, then id asc.
    expect(race.apply(20, goAt + 500, { kind: 'checkpoint', cp: 0 }, [])).toBeTrue();
    expect(race.apply(30, goAt + 300, { kind: 'checkpoint', cp: 0 }, [])).toBeTrue();
    expect(race.standings().map(s => s.id)).toEqual([30, 20, 10, 40]);

    // Advance 10 and 20 to finish; 20 finishes faster than 10.
    for (let cp = 0; cp < totalCp - 1; cp++) {
      race.apply(10, goAt + 100 + cp * 100, { kind: 'checkpoint', cp }, []);
    }
    for (let cp = 1; cp < totalCp - 1; cp++) {
      race.apply(20, goAt + 600 + cp * 100, { kind: 'checkpoint', cp }, []);
    }
    expect(race.apply(10, goAt + 15_000, { kind: 'finish' }, [])).toBeTrue();
    expect(race.apply(20, goAt + 10_000, { kind: 'finish' }, [])).toBeTrue();
    expect(race.apply(30, goAt + 11_000, { kind: 'dnf' }, [])).toBeTrue();
    expect(race.phase(goAt + 11_000)).toBe('running');

    // Prune drops unfinished player 40 so all remaining active players are done -> finished.
    race.prune(new Set([10, 20, 30]));
    expect(race.phase(goAt + 12_000)).toBe('finished');
    expect(race.standings().map(s => s.id)).toEqual([20, 10, 30]);

    // Remains finished even if players ignore subsequent commands, until reset/start/cancel.
    expect(race.apply(30, goAt + 13_000, { kind: 'checkpoint', cp: 1 }, [])).toBeFalse();
    expect(race.phase(goAt + 13_000)).toBe('finished');

    race.reset();
    expect(race.snapshot().phase).toBe('idle');
    expect(race.standings()).toEqual([]);
  });
});
