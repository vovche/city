import type { Page } from 'playwright-core';

export type SumskaLap = 'normal' | 'held';

export const SUMSKA = {
  from: [517.7, 61.8],
  to: [546, -601.3],
  insetM: 12,
  throttleM: 625,
  coverageM: 3000,
  nearM: 1400,
  quietMs: 2500,
  brakeMs: 9000,
  stopMps: 0.35,
  maxStopMps: 0.4,
  driveTimeoutMs: 90_000,
  tileResource: String.raw`/(?:okhtyrka|region)-\d+_\d+(?:-far)?\.(?:glb|bct)(?:\?|$)`,
} as const;

export async function setupSumska(page: Page, lap: SumskaLap, settleSeconds: number) {
  return page.evaluate(
    async ({ lap, route, settleSeconds }) => {
      const bell = window.__bell!;
      const trace = window.__cityTrace;
      if (trace?.version !== 2 || !trace.tiles)
        throw new Error('Stage 0 instrumentation is missing');
      if (bell.quality.get() !== 'high' || document.hidden)
        throw new Error('Expected foreground High');
      const response = await fetch('/okhtyrka/chunks.json');
      if (!response.ok) throw new Error(`Tile manifest HTTP ${response.status}`);
      const manifest = (await response.json()) as {
        world?: string;
        chunks: { id: string; centre: [number, number] }[];
      };
      const dx = route.to[0] - route.from[0];
      const dz = route.to[1] - route.from[1];
      const length = Math.hypot(dx, dz);
      const ux = dx / length;
      const uz = dz / length;
      const x = route.from[0] + ux * route.insetM;
      const z = route.from[1] + uz * route.insetM;
      const yaw = Math.atan2(-ux, -uz);
      const wanted = manifest.chunks.filter(
        tile => Math.hypot(tile.centre[0] - x, tile.centre[1] - z) <= route.coverageM,
      );
      const variants = trace.tiles.variants()!;
      const SETTLE_POLL_MS = 100;
      const wait = () => new Promise(resolve => setTimeout(resolve, SETTLE_POLL_MS));
      const until = async (test: () => boolean, label: string) => {
        const deadline = performance.now() + settleSeconds * 1000;
        while (!test()) {
          if (performance.now() >= deadline) throw new Error(`Sumska did not settle: ${label}`);
          await wait();
        }
      };
      let heldFrom: [string, string][] | null = null;
      if (lap === 'held') {
        await until(trace.tiles.idle, 'end of normal streaming');
        await trace.tiles.hold();
        heldFrom = Array.from(variants).sort(([a], [b]) => a.localeCompare(b));
      }
      bell.drive!.place(x, z, yaw);
      const placedAt = performance.now();
      const tileResource = new RegExp(route.tileResource);
      const coverage = () =>
        wanted
          .filter(tile => {
            const variant = variants.get(tile.id);
            return (
              !variant ||
              (Math.hypot(tile.centre[0] - x, tile.centre[1] - z) <= route.nearM &&
                variant !== 'near')
            );
          })
          .map(tile => tile.id);
      await until(() => {
        const lastTile = [
          ...(performance.getEntriesByType('resource') as PerformanceResourceTiming[]),
          ...(trace.workerResources ?? []),
        ].reduce((last, entry) => {
          return tileResource.test(entry.name) ? Math.max(last, entry.responseEnd) : last;
        }, placedAt);
        return (
          trace.tiles!.idle() &&
          performance.now() - Math.max(lastTile, trace.lastTileWork) >= route.quietMs &&
          (lap === 'held' || coverage().length === 0)
        );
      }, 'coverage, idle queue and tile request quiet');
      return {
        x,
        z,
        yaw,
        ux,
        uz,
        wanted: wanted.length,
        manifestWorld: manifest.world ?? null,
        missingStartTiles: coverage(),
        heldFrom,
        settleMs: performance.now() - placedAt,
        centres: Object.fromEntries(manifest.chunks.map(tile => [tile.id, tile.centre])),
      };
    },
    { route: SUMSKA, lap, settleSeconds },
  );
}
