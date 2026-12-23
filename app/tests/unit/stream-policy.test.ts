import { describe, expect, test } from 'bun:test';
import {
  AHEAD_HOLD_M,
  DEFAULT_TUNING,
  EDITOR_NEAR_M,
  editorTuning,
  parseRadius,
  planStreaming,
  streamFocusXZ,
  type StreamTuning,
  type TileInfo,
} from '../../src/app/stream-policy';
import { parseWorldChunks } from '../../src/app/world-chunks';

const ORIGIN = { x: 0, z: 0 };
// Pinned explicitly so the cone tests do not move if the default is retuned.
const tuning: StreamTuning = { ...DEFAULT_TUNING, aheadRadius: 2600 };

const tile = (id: string, x: number, z = 0, hasFar = true): TileInfo => ({
  id,
  centre: [x, z],
  hasFar,
});
const loaded = (...entries: [string, 'near' | 'far'][]): Map<string, 'near' | 'far'> =>
  new Map(entries);
const plan = (tiles: TileInfo[], at = ORIGIN, state = loaded(), over: Partial<StreamTuning> = {}) =>
  planStreaming({ tiles, loaded: state, position: at, tuning: { ...tuning, ...over } });
/** The same plan while driving along +x at `kmh` km/h. */
const speedPlan = (
  kmh: number,
  tiles: TileInfo[],
  at = ORIGIN,
  state = loaded(),
  over: Partial<StreamTuning> = {},
) =>
  planStreaming({
    tiles,
    loaded: state,
    position: at,
    velocity: { x: kmh / 3.6, z: 0 },
    tuning: { ...tuning, ...over },
  });
/** The same plan while driving along +x at 72 km/h. */
const drivePlan = (
  tiles: TileInfo[],
  at = ORIGIN,
  state = loaded(),
  over: Partial<StreamTuning> = {},
) => speedPlan(72, tiles, at, state, over);

describe('planStreaming', () => {
  test('inside a loaded cluster there is nothing to do', () => {
    const tiles = [tile('a', 0), tile('b', 1000), tile('c', 0, 1000)];
    expect(plan(tiles, ORIGIN, loaded(['a', 'near'], ['b', 'near'], ['c', 'near']))).toEqual({
      load: [],
      unload: [],
    });
  });

  test('near and far zones pick the published variant', () => {
    expect(plan([tile('at-near-edge', tuning.nearRadius)])!.load).toEqual([
      { id: 'at-near-edge', variant: 'near' },
    ]);
    expect(plan([tile('just-past-near', tuning.nearRadius + 1)])!.load).toEqual([
      { id: 'just-past-near', variant: 'far' },
    ]);
    expect(plan([tile('at-far-edge', tuning.farRadius)])!.load).toEqual([
      { id: 'at-far-edge', variant: 'far' },
    ]);
    expect(plan([tile('past-far', tuning.farRadius + 1)])!.load).toEqual([]);
  });

  test('the ahead cone prefetches full detail inside aheadRadius', () => {
    // 2.2 km is past nearRadius but inside the cone: load near now so crossing 1.4 km is free.
    expect(drivePlan([tile('ahead', 2200)]).load).toEqual([{ id: 'ahead', variant: 'near' }]);
    // Behind, the old radii apply: the same tile is only a far candidate.
    expect(drivePlan([tile('behind', -2200)]).load).toEqual([{ id: 'behind', variant: 'far' }]);
  });

  test('the cone ends at aheadRadius and at its angle', () => {
    expect(drivePlan([tile('at-edge', tuning.aheadRadius)]).load).toEqual([
      { id: 'at-edge', variant: 'near' },
    ]);
    expect(drivePlan([tile('past-edge', tuning.aheadRadius + 1)]).load).toEqual([
      { id: 'past-edge', variant: 'far' },
    ]);
    // 45° off the heading is inside the ≈±69° cone; 76° is outside it.
    expect(drivePlan([tile('side-in', 1800, 1800)]).load).toEqual([
      { id: 'side-in', variant: 'near' },
    ]);
    expect(drivePlan([tile('side-out', 600, 2400)]).load).toEqual([
      { id: 'side-out', variant: 'far' },
    ]);
  });

  test('a loaded far tile ahead is promoted to near at walking pace', () => {
    expect(speedPlan(10, [tile('t', 2200)], ORIGIN, loaded(['t', 'far']))).toEqual({
      load: [{ id: 't', variant: 'near' }],
      unload: ['t'],
    });
  });

  test('after a stop a prefetched near tile is not replaced immediately', () => {
    const state = loaded(['t', 'near']);
    const holdEdge = tuning.aheadRadius + AHEAD_HOLD_M;
    // The player braked right after the prefetch: the tile would be far by distance alone.
    expect(plan([tile('t', 2200)], ORIGIN, state)).toEqual({ load: [], unload: [] });
    expect(plan([tile('t', holdEdge)], ORIGIN, state)).toEqual({ load: [], unload: [] });
    // Only past the hold radius is it replaced by far, in the same tick.
    expect(plan([tile('t', holdEdge + 1)], ORIGIN, state)).toEqual({
      load: [{ id: 't', variant: 'far' }],
      unload: ['t'],
    });
  });

  test('hysteresis: 50 m jitter at a load radius does not blink', () => {
    const state = loaded(['near-tile', 'near'], ['far-tile', 'far']);
    // A loaded near tile stays near even when the far zone is already wanted.
    expect(plan([tile('near-tile', tuning.nearRadius + 50)], ORIGIN, state)).toEqual({
      load: [],
      unload: [],
    });
    // A loaded near tile is dropped only past the ahead hold, well beyond unloadNear.
    expect(plan([tile('near-tile', tuning.unloadNear)], ORIGIN, state)).toEqual({
      load: [],
      unload: [],
    });
    // A loaded far tile stays far until unloadFar.
    expect(plan([tile('far-tile', tuning.farRadius + 50)], ORIGIN, state)).toEqual({
      load: [],
      unload: [],
    });
    expect(plan([tile('far-tile', tuning.unloadFar + 1)], ORIGIN, state)).toEqual({
      load: [],
      unload: ['far-tile'],
    });
  });

  test('a loaded near tile past the ahead hold is replaced by far in the same tick', () => {
    const pastHold = tuning.aheadRadius + AHEAD_HOLD_M + 10;
    expect(plan([tile('t', pastHold)], ORIGIN, loaded(['t', 'near']))).toEqual({
      load: [{ id: 't', variant: 'far' }],
      unload: ['t'],
    });
  });

  test('without a far GLB the far zone loads the full tile', () => {
    expect(plan([tile('no-far', 3000, 0, false)])!.load).toEqual([
      { id: 'no-far', variant: 'near' },
    ]);
    // And it is not dropped at unloadNear, only at unloadFar.
    expect(
      plan([tile('no-far', tuning.unloadNear + 100, 0, false)], ORIGIN, loaded(['no-far', 'near'])),
    ).toEqual({ load: [], unload: [] });
    expect(
      plan([tile('no-far', tuning.unloadFar + 1, 0, false)], ORIGIN, loaded(['no-far', 'near']))
        .unload,
    ).toEqual(['no-far']);
  });

  test('a far tile inside the near radius upgrades: unload before load', () => {
    const result = plan([tile('t', 1000)], ORIGIN, loaded(['t', 'far']))!;
    expect(result.unload).toEqual(['t']);
    expect(result.load).toEqual([{ id: 't', variant: 'near' }]);
  });

  test('tiles ahead of the movement load first, then by distance', () => {
    const tiles = [tile('behind', -500), tile('ahead', 900), tile('left', 0, -700)];
    const result = drivePlan(tiles);
    expect(result.load).toEqual([
      { id: 'ahead', variant: 'near' },
      { id: 'behind', variant: 'near' },
      { id: 'left', variant: 'near' },
    ]);
  });

  test('velocity ≈ 0 falls back to plain distance order', () => {
    const tiles = [tile('far', 1000), tile('near', 200), tile('middle', 600)];
    const result = planStreaming({
      tiles,
      loaded: new Map(),
      position: ORIGIN,
      velocity: { x: 0, z: 0.1 },
      tuning,
    });
    expect(result.load.map(item => item.id)).toEqual(['near', 'middle', 'far']);
  });

  test('unloads are farthest first', () => {
    const tiles = [tile('a', 6000), tile('b', 7000), tile('c', 6500)];
    const state = loaded(['a', 'far'], ['b', 'far'], ['c', 'far']);
    expect(plan(tiles, ORIGIN, state).unload).toEqual(['b', 'c', 'a']);
  });
});

describe('planStreaming while driving', () => {
  const close = tuning.nearRadius * tuning.closeNearFraction;

  test('at 72 km/h a far tile 1 km out stays far: no near import in a moving frame', () => {
    expect(drivePlan([tile('t', 1000)], ORIGIN, loaded(['t', 'far']))).toEqual({
      load: [],
      unload: [],
    });
  });

  test('at 72 km/h a far tile already close is promoted to near', () => {
    expect(drivePlan([tile('t', 400)], ORIGIN, loaded(['t', 'far']))).toEqual({
      load: [{ id: 't', variant: 'near' }],
      unload: ['t'],
    });
  });

  test('the promotion radius is inclusive and scales with the tuned near radius', () => {
    expect(drivePlan([tile('edge', close)], ORIGIN, loaded(['edge', 'far'])).load).toEqual([
      { id: 'edge', variant: 'near' },
    ]);
    expect(drivePlan([tile('past', close + 1)], ORIGIN, loaded(['past', 'far'])).load).toEqual([]);
    // `?radius=near,...` keeps the fraction: 0.35 of 2 km is 700 m.
    const shrunk = { nearRadius: 2000 };
    expect(drivePlan([tile('in', 700)], ORIGIN, loaded(['in', 'far']), shrunk).load).toEqual([
      { id: 'in', variant: 'near' },
    ]);
    expect(drivePlan([tile('out', 701)], ORIGIN, loaded(['out', 'far']), shrunk).load).toEqual([]);
  });

  test('slowing down restores the details on the next tick', () => {
    const state = loaded(['t', 'far']);
    expect(drivePlan([tile('t', 1000)], ORIGIN, state)).toEqual({ load: [], unload: [] });
    // 30 km/h is inside the hysteresis band: the plain policy is back.
    expect(speedPlan(30, [tile('t', 1000)], ORIGIN, state)).toEqual({
      load: [{ id: 't', variant: 'near' }],
      unload: ['t'],
    });
    // 18 km/h is slow driving: the same.
    expect(speedPlan(18, [tile('t', 1000)], ORIGIN, state).load).toEqual([
      { id: 't', variant: 'near' },
    ]);
  });

  test('the fast band starts above 45 km/h', () => {
    const state = loaded(['t', 'far']);
    expect(speedPlan(45, [tile('t', 1000)], ORIGIN, state).load).toEqual([
      { id: 't', variant: 'near' },
    ]);
    expect(speedPlan(46, [tile('t', 1000)], ORIGIN, state)).toEqual({ load: [], unload: [] });
  });

  test('a loaded near tile is never downgraded at speed', () => {
    expect(drivePlan([tile('ahead', 1500)], ORIGIN, loaded(['ahead', 'near']))).toEqual({
      load: [],
      unload: [],
    });
    expect(drivePlan([tile('behind', -1500)], ORIGIN, loaded(['behind', 'near']))).toEqual({
      load: [],
      unload: [],
    });
  });

  test('a tile with no far GLB still loads full detail at speed', () => {
    expect(drivePlan([tile('no-far', 1000, 0, false)])).toEqual({
      load: [{ id: 'no-far', variant: 'near' }],
      unload: [],
    });
  });

  test('standing still keeps the old policy', () => {
    expect(plan([tile('t', 1000)], ORIGIN, loaded(['t', 'far']))).toEqual({
      load: [{ id: 't', variant: 'near' }],
      unload: ['t'],
    });
  });
});

describe('parseRadius', () => {
  test('defaults when absent or malformed', () => {
    for (const bad of [
      null,
      '',
      '1000,2000',
      '1000,2000,3000',
      '1000,2000,3000,4000,5000,6000',
      '1000,2000,1500,4000,5000,',
      'a,2000,3000,4000',
      '0,2000,3000,4000',
      '-1000,2000,3000,4000',
      '3000,2000,4000,5000',
    ]) {
      expect(parseRadius(bad)).toEqual(DEFAULT_TUNING);
    }
  });

  test('accepts four coherent positive radii and keeps the default ahead radius', () => {
    expect(parseRadius('1000, 3000, 1500, 4000')).toEqual({
      nearRadius: 1000,
      farRadius: 3000,
      unloadNear: 1500,
      unloadFar: 4000,
      aheadRadius: DEFAULT_TUNING.aheadRadius,
      fastSpeedKmh: DEFAULT_TUNING.fastSpeedKmh,
      slowSpeedKmh: DEFAULT_TUNING.slowSpeedKmh,
      closeNearFraction: DEFAULT_TUNING.closeNearFraction,
      maxConcurrent: DEFAULT_TUNING.maxConcurrent,
    });
  });

  test('the optional fifth value sets the ahead radius', () => {
    expect(parseRadius('1,2,3,4,5')).toMatchObject({ nearRadius: 1, aheadRadius: 5 });
    expect(parseRadius('1000,2000,3000,4000,5000')).toEqual({
      nearRadius: 1000,
      farRadius: 2000,
      unloadNear: 3000,
      unloadFar: 4000,
      aheadRadius: 5000,
      fastSpeedKmh: DEFAULT_TUNING.fastSpeedKmh,
      slowSpeedKmh: DEFAULT_TUNING.slowSpeedKmh,
      closeNearFraction: DEFAULT_TUNING.closeNearFraction,
      maxConcurrent: DEFAULT_TUNING.maxConcurrent,
    });
  });

  test('an unusable fifth value is ignored, the four radii still apply', () => {
    for (const fifth of ['x', '0', '-500', '', '900', '1000']) {
      expect(parseRadius(`1000,2000,3000,4000,${fifth}`)).toEqual({
        nearRadius: 1000,
        farRadius: 2000,
        unloadNear: 3000,
        unloadFar: 4000,
        aheadRadius: DEFAULT_TUNING.aheadRadius,
        fastSpeedKmh: DEFAULT_TUNING.fastSpeedKmh,
        slowSpeedKmh: DEFAULT_TUNING.slowSpeedKmh,
        closeNearFraction: DEFAULT_TUNING.closeNearFraction,
        maxConcurrent: DEFAULT_TUNING.maxConcurrent,
      });
    }
  });
});

test('the default tuning prefetches 2.6 km ahead', () => {
  expect(DEFAULT_TUNING.aheadRadius).toBe(2600);
  expect(DEFAULT_TUNING.aheadRadius).toBeGreaterThan(DEFAULT_TUNING.nearRadius);
});

test('H1: a fly camera, not the walker at spawn, is the streaming focus', () => {
  expect(streamFocusXZ({ x: -3000, z: 4200 })).toEqual({ x: -3000, z: 4200 });
  const walkerAtSpawn = { x: 574, z: 357 };
  const focus = streamFocusXZ({ x: -3000, z: -3000 });
  const result = planStreaming({
    tiles: [tile('under-camera', -3000, -3000), tile('spawn', walkerAtSpawn.x, walkerAtSpawn.z)],
    loaded: new Map(),
    position: focus,
    tuning: DEFAULT_TUNING,
  });
  expect(result.load[0]).toEqual({ id: 'under-camera', variant: 'near' });
});

test('the default tuning defers far upgrades above 45 km/h inside 35% of the near radius', () => {
  expect(DEFAULT_TUNING.fastSpeedKmh).toBe(45);
  expect(DEFAULT_TUNING.slowSpeedKmh).toBe(20);
  expect(DEFAULT_TUNING.closeNearFraction).toBe(0.35);
  expect(DEFAULT_TUNING.slowSpeedKmh).toBeLessThan(DEFAULT_TUNING.fastSpeedKmh);
});

test('an old manifest without far/bounds still parses', () => {
  const manifest = {
    format: 1,
    grid: 1,
    spawn: '0_0',
    chunks: [{ id: '0_0', glb: 'okhtyrka-0_0.glb', centre: [0, 0], bytes: 10, triangles: 1 }],
  };
  const parsed = parseWorldChunks(manifest)!;
  expect(parsed.chunks[0]).toMatchObject({ id: '0_0', centre: [0, 0] });
  expect(parsed.chunks[0]!.far).toBeUndefined();
});

describe('editorTuning', () => {
  test('the editor keeps full detail only near its target; far tiles cover the rest', () => {
    const t = editorTuning(DEFAULT_TUNING);
    expect(t.nearRadius).toBe(EDITOR_NEAR_M);
    expect(t.farRadius).toBe(DEFAULT_TUNING.farRadius);
    expect(t.unloadFar).toBe(DEFAULT_TUNING.unloadFar);
    expect(t.aheadRadius).toBe(EDITOR_NEAR_M);
    // The order the planner relies on.
    expect(t.nearRadius).toBeLessThan(t.farRadius);
    expect(t.nearRadius).toBeLessThan(t.unloadNear);
    expect(t.unloadNear).toBeLessThan(t.unloadFar);
  });

  test('a custom radius with a smaller near zone is kept', () => {
    const custom = parseRadius('200,3000,600,4000');
    expect(editorTuning(custom).nearRadius).toBe(200);
    expect(editorTuning(custom).unloadNear).toBe(600);
  });

  test('far fewer full tiles are wanted around the editor than around the player', () => {
    const tiles: TileInfo[] = [];
    for (let x = -1200; x <= 1200; x += 200)
      for (let z = -1200; z <= 1200; z += 200) tiles.push(tile(`${x}/${z}`, x, z));
    const count = (t: StreamTuning) =>
      planStreaming({ tiles, loaded: loaded(), position: ORIGIN, tuning: t }).load.filter(
        l => l.variant === 'near',
      ).length;
    const player = count({ ...DEFAULT_TUNING });
    const editor = count(editorTuning(DEFAULT_TUNING));
    expect(player).toBeGreaterThan(100);
    expect(editor).toBeLessThan(30);
  });
});
