import type { Page } from 'playwright-core';
import { withTimeout } from './city-bench-host';
import { attributeFrames, frameStats, importSummary, tileFailure } from './city-frame-trace';
import { driveSumska } from './city-sumska-drive';
import { SUMSKA, setupSumska, type SumskaLap } from './city-sumska-setup';

const MANIFEST_AND_HOLD_TIMEOUT_MS = 30_000;
const MIN_SETTLE_TIMEOUT_SECONDS = 30;

export async function sumskaLap(
  page: Page,
  lap: SumskaLap,
  settleSeconds: number,
  viewport: { width: number; height: number },
) {
  const settleTimeoutSeconds = Math.max(MIN_SETTLE_TIMEOUT_SECONDS, settleSeconds);
  // Held laps wait for streaming to finish before placement, then settle again.
  const settleWaits = lap === 'held' ? 2 : 1;
  const setupTimeoutMs = MANIFEST_AND_HOLD_TIMEOUT_MS + settleWaits * settleTimeoutSeconds * 1000;
  const setup = await withTimeout(
    setupSumska(page, lap, settleTimeoutSeconds),
    setupTimeoutMs,
    `Sumska setup (${lap})`,
  );
  const raw = await driveSumska(page, setup, lap, viewport);
  return summarizeLap(setup, raw);
}

function summarizeLap(
  setup: Awaited<ReturnType<typeof setupSumska>>,
  raw: Awaited<ReturnType<typeof driveSumska>>,
) {
  const frames = attributeFrames(raw.frames, raw.events, raw.brakeAt, raw.stoppedAt);
  const tiles = raw.events
    .filter(event => event.name === 'request' && event.kind === 'tile')
    .map(request => {
      const events = raw.events.filter(event => event.tile === request.tile);
      const ready = events.find(event => event.name === 'ready')?.start ?? null;
      const firstDraw = events.find(event => event.name === 'firstDraw')?.start ?? null;
      const pose =
        firstDraw !== null ? raw.frames.find(frame => frame.t >= firstDraw)?.pose : undefined;
      const centre = setup.centres[request.id!];
      const freeze: Record<string, { count: number; ms: number }> = {};
      for (const event of events) {
        if (!event.name.startsWith('freeze') || event.end === undefined) continue;
        const counter = (freeze[`${event.name}:${event.type}`] ??= { count: 0, ms: 0 });
        counter.count++;
        counter.ms += event.end - event.start;
      }
      return {
        ...request,
        ...importSummary(events, request.tile!),
        ready,
        firstDraw,
        firstDrawMs: firstDraw === null ? null : firstDraw - request.start,
        readyMs: ready === null ? null : ready - request.start,
        freeze,
        firstDrawDistanceM:
          pose && centre ? Math.hypot(pose.x - centre[0], pose.z - centre[1]) : null,
      };
    });
  function tileSummary(attempts: typeof tiles) {
    const near = attempts.filter(tile => tile.variant === 'near');
    const latency = (group: typeof tiles) =>
      frameStats(group.flatMap(tile => (tile.firstDrawMs === null ? [] : [tile.firstDrawMs])));
    const requestToFirstDrawMs = latency(attempts);
    const nearRequestToFirstDrawMs = latency(near);
    const requestToReadyMs = frameStats(
      attempts.flatMap(tile => (tile.readyMs === null ? [] : [tile.readyMs])),
    );
    return {
      requestToReadyMs,
      missingReady: attempts.length - requestToReadyMs.count,
      requestToFirstDrawMs,
      nearRequestToFirstDrawMs,
      missingFirstDraw: attempts.length - requestToFirstDrawMs.count,
      missingNearFirstDraw: near.length - nearRequestToFirstDrawMs.count,
    };
  }
  const invalid: string[] = [];
  const finitePose = (pose: typeof raw.endPose) =>
    Number.isFinite(pose.x) &&
    Number.isFinite(pose.y) &&
    Number.isFinite(pose.z) &&
    Number.isFinite(pose.yaw) &&
    Number.isFinite(pose.speed);
  if (!raw.frames.every(frame => finitePose(frame.pose)) || !finitePose(raw.endPose))
    invalid.push('Non-finite car pose');
  if (
    raw.gl.before.lost ||
    raw.gl.after.lost ||
    raw.gl.errorsBefore.length ||
    raw.gl.errorsAfter.length
  )
    invalid.push('WebGL context lost or reported errors');
  if (
    JSON.stringify(raw.gl.before.viewport) !== JSON.stringify(raw.gl.after.viewport) ||
    JSON.stringify(raw.gl.before.drawingBuffer) !== JSON.stringify(raw.gl.after.drawingBuffer)
  )
    invalid.push('WebGL dimensions changed during lap');
  if (raw.errors.length || raw.shaderErrors.length) invalid.push('Game or shader errors');
  const failure = tileFailure(raw.events);
  if (failure) invalid.push(failure);
  if (raw.nearCoverage.end?.length) invalid.push('Missing near tiles at end of lap');
  if (!raw.endWork.idle || raw.endWork.pending.length || raw.endWork.deferred)
    invalid.push('Tile work remained at end of lap');
  if (raw.reason !== 'complete') invalid.push(raw.reason);
  if (
    raw.stoppedAt === null ||
    Math.abs(raw.frames.at(-1)?.pose.speed ?? Infinity) > SUMSKA.maxStopMps
  )
    invalid.push('Car did not come to a stop');
  if (raw.lap === 'held') {
    if (
      raw.changes.length ||
      tiles.length ||
      JSON.stringify(setup.heldFrom) !== JSON.stringify(raw.initialTiles) ||
      JSON.stringify(raw.initialTiles) !== JSON.stringify(raw.endTiles)
    )
      invalid.push('Held tiles changed');
    const completedCapture = raw.events.some(pass => {
      if (
        pass.name !== 'cubePass' ||
        pass.end === undefined ||
        raw.brakeAt === null ||
        pass.start <= raw.brakeAt
      )
        return false;
      const faces = new Set(
        raw.events
          .filter(
            face =>
              face.name === 'cubeFace' &&
              face.texture === pass.texture &&
              face.start >= pass.start &&
              face.start <= pass.end!,
          )
          .map(face => face.face),
      );
      return [0, 1, 2, 3, 4, 5].every(face => faces.has(face));
    });
    if (!completedCapture) invalid.push('No complete cubemap pass after braking on held tiles');
  }
  const phases = (['drive', 'brake-stop'] as const).map(phase => {
    const phaseFrames = frames.filter(frame => frame.phase === phase);
    const eventIndices = [...new Set(phaseFrames.flatMap(frame => frame.eventIndices))].sort(
      (a, b) => a - b,
    );
    const probeEvents = eventIndices.flatMap(index => {
      const event = raw.events[index]!;
      return event.kind === 'probe' ? [event] : [];
    });
    const phaseTiles = tiles.filter(tile =>
      phase === 'drive'
        ? raw.brakeAt === null || tile.start <= raw.brakeAt
        : raw.brakeAt !== null && tile.start > raw.brakeAt,
    );
    return {
      phase,
      ...frameStats(phaseFrames.map(frame => frame.dt)),
      eventIndices,
      probe: {
        requests: probeEvents.filter(event => event.name === 'request').length,
        environmentChanges: probeEvents.filter(event => event.name === 'environment').length,
        globalDirtyCalls: probeEvents.filter(event => event.name === 'globalDirty').length,
        globalDirtyMs: probeEvents
          .filter(event => event.name === 'globalDirty')
          .reduce((sum, event) => sum + (event.end! - event.start), 0),
        cubePasses: probeEvents.filter(event => event.name === 'cubePass').length,
      },
      tileRequests: phaseTiles.length,
      ...tileSummary(phaseTiles),
      stats:
        phase === 'drive'
          ? { before: raw.stats.before, after: raw.stats.brake }
          : { before: raw.stats.brake, stopped: raw.stats.stopped, after: raw.stats.after },
    };
  });
  const motion = (['driving', 'braking', 'stopped'] as const).map(motion => ({
    motion,
    ...frameStats(frames.filter(frame => frame.motion === motion).map(frame => frame.dt)),
  }));
  const { centres: _centres, ...settle } = setup;
  return {
    ...raw,
    ...tileSummary(tiles),
    intervals: frames,
    phases,
    motion,
    tiles,
    settle,
    invalid,
  };
}
