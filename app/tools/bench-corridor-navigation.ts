// From app: bun tools/bench-corridor-navigation.ts. Use the same script on both revisions.
import { corridorAtlas, corridorSettlement } from '../src/app/corridor-navigation';
import { planSigns } from '../src/app/corridor-signs';
import { surveyPackages } from '../src/app/survey-catalog';

const WARMUP = 3;
const BATCHES = 9;
function measure(run: () => unknown) {
  const samples = [];
  let result;
  for (let i = 0; i < WARMUP + BATCHES; i++) {
    const start = performance.now();
    result = run();
    const ms = performance.now() - start;
    if (i >= WARMUP) samples.push(ms);
  }
  const medianMs = samples.sort((a, b) => a - b)[BATCHES >> 1]!;
  return { medianMs, checksum: Bun.hash(JSON.stringify(result)).toString(16) };
}

const views = Object.values(corridorAtlas).flatMap(atlas => atlas.route);
const signs = Object.entries(surveyPackages).map(([id, pack]) => ({
  id,
  ...measure(() => planSigns(id, pack.name)),
}));
const labels = measure(() => views.map(([x, z]) => corridorSettlement(x, z)));
console.log(JSON.stringify({ views: views.length, labels, signs }));
