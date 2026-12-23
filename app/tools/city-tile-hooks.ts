import { cityImportHooks } from './city-import-hooks';

export type Edit = readonly [marker: string, replacement: string];
export const after = (marker: string, code: string): Edit => [marker, `${marker}\n${code}`];

export function renderTileHooks(): Record<string, Edit[]> {
  return {
    'render/tile-render.ts': [
      after(
        'return {\n      meshes,\n      materials: prepared.length ? [...materials, ...prepared] : materials,',
        '      __cityBoundBatches: prepared.length,',
      ),
    ],
    'render/tile-budget.ts': [
      [
        'return this.clock.nextFrame().then(() => {',
        `const yieldAt = performance.now();
      return this.clock.nextFrame().then(() => {
        bench.wall(this.trace,'frameYield',yieldAt);`,
      ],
    ],
    'render/world-tile.ts': [
      [
        'await runBudgeted(tile.staticMeshes, freezeOne, budget);',
        `const freezeAt = performance.now();
      try { await runBudgeted(tile.staticMeshes, mesh => bench.span(budget.trace,'freeze',()=>freezeOne(mesh),'worldMatrix'), budget); }
      finally { bench.wall(budget.trace,'prepareMeshes',freezeAt); }`,
      ],
    ],
    'render/world.ts': [
      [
        'const importTile = (info: WorldChunk, useFar: boolean, budget?: TileBudget)',
        'const importTile = (info: WorldChunk, useFar: boolean, trace?: ReturnType<typeof bench.begin>, budget?: TileBudget)',
      ],
      [
        'useFar ? info.farBctBytes : info.bctBytes',
        'useFar ? info.farBctBytes : info.bctBytes, trace',
      ],
      after(
        'world.loadCityChunk = async (id, variant, options) => {',
        `
      const trace = options.budget.trace;
      let outcome = false, failure, importing = false;
      try {`,
      ),
      [
        "if (!stillCurrent()) return 'superseded';\n    if (old",
        "if (!stillCurrent()) return outcome = 'superseded'; if (old",
      ],
      [
        'const imported = await importTile(info, useFar, options.budget);',
        `
      const importAt = performance.now();
      importing = true;
      let imported;
      try { imported = await importTile(info, useFar, trace, options.budget); }
      finally { bench.wall(trace,'import',importAt); }
      importing = false;
      const prepareAt = performance.now();
      let publish;
      try {`,
      ],
      [
        'chunk => stageTile(id, chunk, options.budget)',
        "chunk => bench.span(trace,'stageTile',()=>stageTile(id, chunk, options.budget))",
      ],
      [
        "if (!stillCurrent()) return 'superseded';\n        const frame",
        "if (!stillCurrent()) return outcome = 'superseded'; const frame",
      ],
      [
        "if (!stillCurrent()) return 'superseded';\n        options.budget.charge(imported, finalizeAtlas);",
        "if (!stillCurrent()) return outcome = 'superseded'; options.budget.charge(imported, () => bench.span(trace,'atlasFinalize',finalizeAtlas));",
      ],
      [
        "if (!stillCurrent()) return 'superseded';\n      const sorted = options.budget.charge(imported, classify);",
        "if (!stillCurrent()) return outcome = 'superseded'; const sorted = options.budget.charge(imported, bench.step(trace,'classify',classify));",
      ],
      [
        "const publish = await staged.prepare(freezeOne, options, stillCurrent);\n      if (!publish || !stillCurrent()) return 'superseded';",
        `
      publish = await staged.prepare(freezeOne, options, stillCurrent);
      } finally { bench.wall(trace,'prepare',prepareAt); }
      if (!publish || !stillCurrent()) return outcome = 'superseded';`,
      ],
      ['staged => {', "staged => bench.span(trace,'publish',()=>{"],
      [
        'release = detachTile(id, old, undo);',
        "release = bench.span(trace,'detachOld',()=>detachTile(id, old, undo));",
      ],
      [
        'integrate(\n              imported,',
        "bench.span(trace,'integrate',()=>integrate(imported,",
      ],
      [
        'undo,\n            );\n            world.registerChunkMeshes(id, staticMeshes, options.budget);',
        `undo, ));
        bench.span(trace,'register',()=>world.registerChunkMeshes(id, staticMeshes, options.budget));`,
      ],
      [
        'staged.reveal();',
        `bench.watch(trace, staticMeshes);
      bench.span(trace,'reveal',()=>staged.reveal());`,
      ],
      [
        'publish();\n            if (old) {\n              if (options.removeOld) options.removeOld(old);\n              else removeShadowCasters(scene, old);\n            }',
        `bench.span(trace,'indices',publish);
        if (old) bench.span(trace,'removeOld',()=>{
          if (options.removeOld) options.removeOld(old);
          else removeShadowCasters(scene, old);
        });`,
      ],
      [
        "release?.();\n        },\n        'publication',\n      );\n      return true;",
        `if (release) bench.span(trace,'releaseOld',release); }), 'publication');
      bench.mark(trace,'published');
      outcome = true;
      return true;`,
      ],
      [
        'if (committed) {',
        `failure = error;
      outcome = importing ? 'importError' : 'error';
      if (committed) {`,
      ],
      [
        "return stillCurrent() ? false : 'superseded';",
        `if (stillCurrent()) return false;
      if (!importing) { outcome = 'superseded'; failure = undefined; }
      return 'superseded';`,
      ],
      [
        'staged.discard();\n        forgetMaterials(staged.candidates);\n      }\n    }',
        `
        bench.span(trace,'discard',()=>{staged.discard(); forgetMaterials(staged.candidates);});
      }
    }
    } catch(error) { outcome = 'error'; failure = error; throw error; }
    finally { bench.finish(trace,outcome,failure); }`,
      ],
      // Carry the registering tile through bind retries, even after finish removes it.
      after(
        'world.registerChunkMeshes = (id, meshes, budget) => {',
        'const owner = bench.pending.get(id);',
      ),
      [
        'candidates.add(material);\n      adopt(material, budget);',
        'candidates.add(material);\n      adopt(material, budget, owner);',
      ],
    ],
    'render/world-materials.ts': [
      ...['adopt', 'freezeWhenDrawn'].map((name): Edit => [
        `const ${name} = (material: Material, budget?: TileBudget): void => {`,
        `const ${name} = (material: Material, budget?: TileBudget, owner?: ReturnType<typeof bench.begin>): void => {`,
      ]),
      [
        'materials.add(material);\n    freezeWhenDrawn(material, budget);',
        'materials.add(material);\n    freezeWhenDrawn(material, budget, owner);',
      ],
      [
        'freezeWhenDrawn(material, budget);\n          return;',
        'freezeWhenDrawn(material, budget, owner);\n          return;',
      ],
      [
        '          material.freeze();',
        "          bench.span(owner, 'freezeFinal', () => material.freeze(), material.getClassName());",
      ],
    ],
    'render/outdoor-batches.ts': [
      ...[
        ['mergeCandidate', 'plan.collect'],
        ['mergeGroup', 'plan.buildGroup'],
        ['disposeSource', 'disposeSource'],
      ].map(([name, fn]): Edit => [
        `, ${fn}, budget)`,
        `, bench.step(budget.trace,'${name}',${fn},${name !== 'mergeGroup'}), budget)`,
      ]),
      [
        'budget.charge(world, plan.finish)',
        "budget.charge(world,bench.step(budget.trace,'mergeFinish',plan.finish))",
      ],
      [
        '  material.freeze();',
        "  bench.span(bench.current, 'freezeBatch', () => material.freeze(), material.getClassName());",
      ],
      [
        '  batch.freezeWorldMatrix();',
        "  bench.span(bench.current, 'freezeBatch', () => batch.freezeWorldMatrix(), 'worldMatrix');",
      ],
    ],
    'render/warmup.ts': [
      [
        'mesh => {\n      if (!mesh.isDisposed()',
        "bench.step(budget.trace,'warmupScan', mesh => { if (!mesh.isDisposed()",
      ],
      [
        'addRepresentative(pending, mesh, mesh.material);\n      }\n    },',
        'addRepresentative(pending, mesh, mesh.material); } },true),',
      ],
      [
        '({ mesh, material }) => mesh.isDisposed() || mesh.material !== material || mesh.isReady(true),',
        "bench.step(budget.trace,'warmupReady',({ mesh, material }) => mesh.isDisposed() || mesh.material !== material || mesh.isReady(true),true),",
      ],
      [
        'compileWithTimeout(material, mesh, timeoutMs),\n    );',
        "bench.span(budget.trace,'compileStart',()=>compileWithTimeout(material, mesh, timeoutMs)),\n    );",
      ],
    ],
    'render/world-import.ts': cityImportHooks(after),
  };
}
