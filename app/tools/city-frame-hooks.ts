import type { Plugin } from 'vite';
import { after, renderTileHooks, type Edit } from './city-tile-hooks';
import { cityWorkerPlugin, clientTiming } from './city-worker-hooks';

export function cityTracePlugin(file = `${import.meta.dirname}/city-frame-trace.ts`): Plugin {
  const hooks: Record<string, Edit[]> = {
    'app/debug-api.ts': [
      after(
        'window.__bell = debug;',
        `
      bench.attach(scene);
      window.__cityTrace = bench;
      bench.tiles = {
        variants: () => s.world?.chunkVariants,
        idle: () => s.streamer?.benchIdle() === true,
        deferred: () => s.streamer?.stats().deferred ?? null,
        hold: () => new Promise((resolve, reject) => {
          s.streamer.withPaused(() => new Promise(() => resolve())).catch(reject);
        }),
      };
    `,
      ),
    ],
    'app/frame.ts': [
      [
        '    s.zp.update();\n    scene.render();',
        `
    s.zp.update();
    const benchRender = ticking ? bench.beforeRender(scene.activeCamera) : undefined;
    scene.render();
    if (ticking) bench.afterRender(benchRender);`,
      ],
    ],
    'app/streaming.ts': [
      after(
        'unload: id => {',
        `
      const unloadAt = performance.now();
      const variant = loaded.chunkVariants.get(id);
    `,
      ),
      after(
        'load: createCityTileLoader({',
        'beginTrace: (id,variant) => bench.begin(id, variant, loaded.chunkVariants.get(id)),',
      ),
      after('loaded.unloadChunk(id);', 'bench.unload(id, variant, unloadAt);'),
    ],
    'app/city-streamer.ts': [
      after(
        '  /** Loaded tiles right now, for HUD/debug stats. */',
        'benchIdle(): boolean { return !this.busy && this.deferred === 0; }',
      ),
    ],
    'app/city-tile.ts': [
      after(
        'return (id, variant, isCurrent) => {',
        'const trace = services.beginTrace(id, variant); try {',
      ),
      [
        '    });\n  };',
        "    }); } catch (error) { bench.finish(trace,'error',error); throw error; }\n  };",
      ],
      [
        'new TileBudget(scene, warmupBudgetMs)',
        'Object.assign(new TileBudget(scene, warmupBudgetMs), {trace})',
      ],
      [
        'meshes => {\n            for (const mesh of meshes) mesh.isVisible',
        "bench.step(trace,'styleStep', meshes => { for (const mesh of meshes) mesh.isVisible",
      ],
      ['mesh.isVisible = false;\n            }\n          },', 'mesh.isVisible = false; } }),'],
      ...[
        ['style', 'applyClassicLook(scene, loaded, { meshes })'],
        ['lookMeshes', 'services.onChunkMeshes(owned, id)'],
      ].map(([name, call]): Edit => [call!, `bench.span(trace, '${name}', () => ${call})`]),
      ...[
        ['merge', 'mergeOutdoorBatchesIncremental(scene, tile, budget, intended)'],
        ['warmup', 'warmupMaterialsIncremental(scene, drawable, budget)'],
      ].map(([name, call]): Edit => [
        `await ${call};`,
        `const ${name}At = performance.now();
      try { await ${call}; } finally { bench.wall(trace,'${name}',${name}At); }`,
      ]),
      [
        'mesh => {\n            if (mesh.material) remember(mesh.material);\n            if (isBakedParkedMesh(mesh))',
        "bench.step(trace,'drawable',mesh => { if (mesh.material) remember(mesh.material); if (isBakedParkedMesh(mesh))",
      ],
      ['drawable.push(mesh);\n          },', 'drawable.push(mesh); }, true),'],
      [
        'if (!mesh.isReady(true)) retry.push(mesh);',
        "if (!bench.span(trace,'readiness',()=>mesh.isReady(true),undefined,true)) retry.push(mesh);",
      ],
    ],
    'app/city-surfaces.ts': [
      [
        'matchTileSurfaces(plan, m)',
        "bench.span(budget.trace, 'surfaceMatch', () => matchTileSurfaces(plan, m))",
      ],
      ...[
        ['ground', 'stageGround(id, m, index, matched.ground)'],
        ['water', 'stageWater(id, m, field, matched.water)'],
      ].map(([name, call]): Edit => [
        `m => ${call}`,
        `m => {
          const trace = budget.trace;
          const before = bench.events.length;
          const result = bench.span(trace, '${name}', () => ${call});
          // span appends its own event last, unless this trace is inactive.
          const event = bench.events.at(-1);
          if (bench.events.length > before && event.name === '${name}' && event.tile === trace?.tile)
            event.type = !result ? 'absent' : result.direct ? 'prepared' : 'live';
          return result;
        }`,
      ]),
    ],
    'render/tile-client.ts': [clientTiming],
    ...renderTileHooks(),
    'render/street-probe.ts': [
      after('current = probe;', 'bench.watchCube(probe.cubeTexture);'),
      after(
        'probe.cubeTexture.resetRefreshCounter();',
        'bench.capture(probe.cubeTexture.uniqueId, probe.renderList?.length ?? 0);',
      ),
    ],
  };

  const seen = new Set<string>();
  return {
    name: 'bell-city-frame-trace',
    enforce: 'pre',
    config: () => ({ worker: { plugins: () => [cityWorkerPlugin()] } }),
    transform(code, id) {
      const path = id.split('/src/').at(-1)!;
      if (!id.includes('/src/') || !Object.hasOwn(hooks, path)) return;
      if (seen.has(path)) throw Error(`Duplicate city trace module: ${id}`);
      seen.add(path);
      for (const [marker, replacement] of hooks[path]!) {
        if (code.split(marker).length !== 2)
          throw Error(`Missing or ambiguous city trace marker in ${path}: ${marker}`);
        code = code.replace(marker, () => replacement);
      }
      if (path === 'app/city-streamer.ts') return code;
      return `import { cityTrace as bench } from ${JSON.stringify(file)};\n${code}`;
    },
    buildEnd(error) {
      if (!error)
        for (const path of Object.keys(hooks)) {
          if (!seen.has(path)) this.error(`City trace missed module: ${path}`);
        }
    },
  };
}
