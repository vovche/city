import { expect, test } from 'bun:test';
import type { Page } from 'playwright-core';
import type { TraceEvent } from '../../tools/city-frame-trace';
import { sumskaLap } from '../../tools/city-sumska';

test('Sumska counts each visible attempt once in its request phase and lap', async () => {
  const events: TraceEvent[] = [];
  for (let tile = 1; tile <= 21; tile++) {
    const start = tile * 30;
    const request: TraceEvent = {
      kind: 'tile',
      name: 'request',
      tile,
      start,
      id: tile >= 20 ? 'repeat' : String(tile),
      variant: tile === 19 ? 'far' : 'near',
    };
    events.push(request);
    if (tile !== 20)
      events.push({ ...request, name: 'ready', start: start + (tile === 21 ? 1 : tile) });
    if (tile !== 20) events.push({ ...request, name: 'firstDraw', start: start + tile });
  }
  const viewport = { width: 1280, height: 720 };
  const pose = { x: 3, y: 0, z: 4, yaw: 0, speed: 0 };
  const state = { lost: false, viewport, drawingBuffer: viewport };
  const results = [
    { centres: { repeat: [0, 0] } },
    {
      lap: 'normal',
      endPose: pose,
      events,
      brakeAt: 580,
      stoppedAt: 680,
      frames: [0, 580, 613, 647, 680].map(t => ({ t, pose, renderMs: 1 })),
      reason: 'complete',
      stats: {},
      errors: [],
      shaderErrors: [],
      gl: { before: state, after: state, errorsBefore: [], errorsAfter: [] },
      endWork: { idle: true, pending: [], deferred: 0 },
      nearCoverage: { end: [] },
    },
  ];
  const page = { evaluate: async () => results.shift() } as unknown as Page;
  const lap = await sumskaLap(page, 'normal', 30, viewport);
  expect(lap.tiles.slice(-2).map(t => t.firstDrawMs)).toEqual([null, 21]);
  expect(lap.tiles.at(-1)).toMatchObject({ readyMs: 1, firstDrawDistanceM: 5 });
  expect(lap.requestToReadyMs).toMatchObject({ count: 20, p95: 18, max: 19 });
  expect(lap.missingReady).toBe(1);
  expect(lap.requestToFirstDrawMs).toMatchObject({ count: 20, p95: 19, max: 21 });
  expect(lap.nearRequestToFirstDrawMs).toMatchObject({ count: 19, p95: 21 });
  expect(lap.missingFirstDraw).toBe(1);
  expect(lap.phases[0]).toMatchObject({
    requestToReadyMs: { count: 19, p95: 19 },
    missingReady: 0,
    requestToFirstDrawMs: { count: 19, p95: 19 },
    nearRequestToFirstDrawMs: { count: 18, p95: 18 },
    missingFirstDraw: 0,
  });
  expect(lap.phases[1]).toMatchObject({
    requestToReadyMs: { count: 1, p95: 1 },
    missingReady: 1,
    requestToFirstDrawMs: { count: 1, p95: 21 },
    nearRequestToFirstDrawMs: { count: 1, p95: 21 },
    missingFirstDraw: 1,
    missingNearFirstDraw: 1,
    over30fpsBudget: 1,
  });
});
