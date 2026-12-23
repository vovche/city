import type { Page } from 'playwright-core';
import type { TraceFrame } from './city-frame-trace';
import { SUMSKA, type setupSumska, type SumskaLap } from './city-sumska-setup';

export async function driveSumska(
  page: Page,
  setup: Awaited<ReturnType<typeof setupSumska>>,
  lap: SumskaLap,
  viewport: { width: number; height: number },
) {
  return page.evaluate(
    async ({ setup, route, lap, viewport }) => {
      const bell = window.__bell!;
      const drive = bell.drive!;
      const trace = window.__cityTrace!;
      const variants = () =>
        Array.from(trace.tiles!.variants()!).sort(([a], [b]) => a.localeCompare(b));
      const snapshot = () => ({
        ...bell.stats(),
        materials: scene.materials.length,
        geometries: scene.geometries.length,
        internalTextures: scene.getEngine().getLoadedTexturesCache().length,
      });
      const scene = (bell as typeof bell & { zpScene: import('@babylonjs/core/scene').Scene })
        .zpScene;
      const errorsFrom = lap === 'normal' ? 0 : bell.errors.length;
      const shaderErrors = () =>
        (bell as typeof bell & { shaderErrors?: () => unknown[] }).shaderErrors?.() ?? [];
      const shadersFrom = lap === 'normal' ? 0 : shaderErrors().length;
      const webGLVersion = (scene.getEngine() as { webGLVersion?: number }).webGLVersion;
      if (!scene.useRightHandedSystem || webGLVersion !== 2 || devicePixelRatio !== 1)
        throw new Error('Expected the right-handed game scene, WebGL 2 and DPR 1');
      const gl = scene.getEngine().getRenderingCanvas()?.getContext('webgl2');
      if (!gl) throw new Error('Game canvas has no WebGL 2 context');
      const glState = () => ({
        viewport: Array.from(gl.getParameter(gl.VIEWPORT) as Int32Array),
        drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        lost: gl.isContextLost(),
      });
      const MAX_GL_ERROR_POLLS = 16;
      const glErrors = () => {
        const errors: number[] = [];
        for (let i = 0; i < MAX_GL_ERROR_POLLS; i++) {
          const code = gl.getError();
          if (code === gl.NO_ERROR) break;
          errors.push(code);
        }
        return errors;
      };
      const glBefore = glState();
      if (
        glBefore.viewport.join() !== [0, 0, viewport.width, viewport.height].join() ||
        glBefore.drawingBuffer.join() !== [viewport.width, viewport.height].join()
      )
        throw new Error(`Unexpected game WebGL dimensions: ${JSON.stringify(glBefore)}`);
      const glErrorsBefore = glErrors();
      const tileWork = () => ({
        idle: trace.tiles!.idle(),
        deferred: trace.tiles!.deferred(),
        pending: Array.from(trace.pending.values()),
      });
      const frames: TraceFrame[] = [];
      let brakeAt: number | null = null;
      let stoppedAt: number | null = null;
      let brakeWork: ReturnType<typeof tileWork> | null = null;
      let stopWork: ReturnType<typeof tileWork> | null = null;
      let progressM = 0;
      let travelledM = 0;
      const initialTiles = variants();
      const missingNear = (pose: TraceFrame['pose']) =>
        Object.entries(setup.centres)
          .filter(
            ([id, centre]) =>
              Math.hypot(pose.x - centre[0], pose.z - centre[1]) <= route.nearM &&
              trace.tiles!.variants()!.get(id) !== 'near',
          )
          .map(([id]) => id);
      const nearCoverage = {
        brake: null as string[] | null,
        stopped: null as string[] | null,
        end: null as string[] | null,
      };
      const changes: { t: number; id: string; from: string | null; to: string | null }[] = [];
      const known = new Map(initialTiles);
      const before = snapshot();
      let brakeStats: typeof before | null = null;
      let stopStats: typeof before | null = null;
      const marker = (action: string, phase: string, t: number) => {
        console.log(
          `CITY_BENCH ${JSON.stringify({ action, lap, phase, t, epochMs: performance.timeOrigin + t })}`,
        );
      };
      const key = (letter: 'w' | 's', down: boolean) => {
        const event = new KeyboardEvent(down ? 'keydown' : 'keyup', {
          key: letter,
          code: `Key${letter.toUpperCase()}`,
          bubbles: true,
          cancelable: true,
        });
        Object.defineProperty(event, '__bench', { value: true });
        window.dispatchEvent(event);
      };
      const { reason, endWork } = await new Promise<{
        reason: string;
        endWork: ReturnType<typeof tileWork>;
      }>(done => {
        const finish = (reason: string, t: number) => {
          marker('end', brakeAt === null ? 'drive' : 'brake-stop', t);
          const endWork = tileWork();
          trace.stop();
          clearTimeout(watchdog);
          key('w', false);
          key('s', false);
          done({ reason, endWork });
        };
        const WATCHDOG_GRACE_MS = 5000;
        const watchdog = setTimeout(
          () => finish('watchdog', performance.now()),
          route.driveTimeoutMs + route.brakeMs + WATCHDOG_GRACE_MS,
        );
        trace.frame = (t, renderMs) => {
          try {
            if (document.hidden) return finish('hidden', t);
            const pose = drive.pose();
            const previous = frames.at(-1)?.pose;
            frames.push({ t, renderMs, pose });
            if (!previous) {
              marker('begin', 'drive', t);
              trace.start(gl);
              key('w', true);
              return;
            }
            travelledM += Math.hypot(pose.x - previous.x, pose.z - previous.z);
            progressM = (pose.x - setup.x) * setup.ux + (pose.z - setup.z) * setup.uz;
            const now = trace.tiles!.variants()!;
            for (const [id, from] of known) {
              if (now.has(id)) continue;
              changes.push({ t, id, from, to: null });
              known.delete(id);
            }
            for (const [id, to] of now) {
              const from = known.get(id) ?? null;
              if (to === from) continue;
              changes.push({ t, id, from, to });
              known.set(id, to);
            }
            if (brakeAt === null) {
              if (progressM >= route.throttleM) {
                marker('end', 'drive', t);
                brakeStats = snapshot();
                nearCoverage.brake = missingNear(pose);
                brakeAt = t;
                brakeWork = tileWork();
                marker('begin', 'brake-stop', t);
                key('w', false);
                key('s', true);
              } else if (t - frames[0]!.t >= route.driveTimeoutMs) finish('distance timeout', t);
            } else {
              if (stoppedAt === null && Math.abs(pose.speed) <= route.stopMps) {
                stoppedAt = t;
                stopWork = tileWork();
                key('s', false);
                stopStats = snapshot();
                nearCoverage.stopped = missingNear(pose);
              }
              if (t - brakeAt >= route.brakeMs) finish('complete', t);
            }
          } catch (error) {
            finish(String(error), t);
          }
        };
      });
      const endPose = drive.pose();
      nearCoverage.end = missingNear(endPose);
      const start = frames[0]?.t ?? performance.now();
      const end = frames.at(-1)?.t ?? start;
      const tileResource = new RegExp(route.tileResource);
      // Older window-only traces have no worker timing entries.
      const resources = [
        ...(performance.getEntriesByType('resource') as PerformanceResourceTiming[]),
        ...(trace.workerResources ?? []),
      ]
        .filter(entry => entry.responseEnd > start && entry.startTime <= end)
        .sort((a, b) => a.startTime - b.startTime)
        .map(entry => ({
          url: entry.name,
          start: entry.startTime,
          end: entry.responseEnd,
          duration: entry.duration,
          tile: tileResource.test(entry.name),
          initiator: entry.initiatorType,
          fetchStart: entry.fetchStart,
          responseStart: entry.responseStart,
          status: entry.responseStatus || null,
          transferSize: entry.transferSize,
          encodedBodySize: entry.encodedBodySize,
          decodedBodySize: entry.decodedBodySize,
        }));
      return {
        lap,
        start,
        end,
        timeOrigin: performance.timeOrigin,
        frames,
        events: trace.events,
        resources,
        initialTiles,
        endTiles: variants(),
        nearCoverage,
        endPose,
        changes,
        brakeAt,
        stoppedAt,
        progressM,
        travelledM,
        reason,
        version: bell.version,
        webGLVersion,
        dpr: devicePixelRatio,
        gl: {
          before: glBefore,
          after: glState(),
          errorsBefore: glErrorsBefore,
          errorsAfter: glErrors(),
        },
        brakeWork,
        stopWork,
        endWork,
        stats: { before, brake: brakeStats, stopped: stopStats, after: snapshot() },
        errors: bell.errors.slice(errorsFrom),
        shaderErrors: shaderErrors().slice(shadersFrom),
      };
    },
    { setup, route: SUMSKA, lap, viewport },
  );
}
