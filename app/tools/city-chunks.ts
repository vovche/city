// Batch shared code only when it is already part of the same startup paths.
// Grouping by folder can make the start screen import the entire engine.
interface Graph {
  getModuleInfo(id: string): { importedIds: readonly string[] } | null;
}

function imports(graph: Graph, entries: string[]) {
  const found = new Set(entries);
  for (const id of found)
    for (const dependency of graph.getModuleInfo(id)?.importedIds ?? []) found.add(dependency);
  return found;
}

/** Rollup-style chunk names for shared game modules. Dynamic imports stay separate. */
export function cityChunks(src: string) {
  // A new chunking pass supplies fresh module info, including on a watched rebuild.
  const cache = new WeakMap<object, Map<string, string>>();
  const file = (name: string) => `${src}/${name}.ts`;
  const game = file('app/app');
  return (id: string, graph: Graph): string | undefined => {
    const root = graph.getModuleInfo(game);
    if (!root) return;
    let names = cache.get(root);
    if (!names) {
      names = new Map();
      cache.set(root, names);
      const early = imports(graph, [
        file('main'),
        file('start/start-screen'),
        file('ui/friends/lobby'),
        file('app/world-source'),
        file('stats/browser'),
      ]);
      const studio = imports(graph, [file('car-studio/studio')]);
      const survey = imports(graph, [file('poltava'), file('corridor')]);
      for (const path of imports(graph, [game])) {
        if (early.has(path)) continue;
        const cars = studio.has(path) ? '-cars' : '';
        const flight = survey.has(path) ? '-flight' : '';
        names.set(path, 'city-shared' + cars + flight);
      }
    }
    return names.get(id);
  };
}
