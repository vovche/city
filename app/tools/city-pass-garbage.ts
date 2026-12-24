// How many bytes a frame of the city pass leaves for the collector, in V8 as in Chrome:
//   bun build --target=node tools/city-pass-garbage.ts --outfile=/tmp/g.mjs && node --expose-gc /tmp/g.mjs
import { fakePass, textures } from '../tests/unit/city-pass-fixture';

const FRAMES = 20_000;
const WARM = 5000;
const { gc } = globalThis as unknown as { gc(): void };

function perCall(name: string, work: () => void): void {
  for (let i = 0; i < WARM; i++) work();
  const rounds = Array.from({ length: 5 }, () => {
    gc();
    const before = process.memoryUsage().heapUsed;
    const from = performance.now();
    for (let i = 0; i < FRAMES; i++) work();
    const ms = (performance.now() - from) / FRAMES;
    return { bytes: (process.memoryUsage().heapUsed - before) / FRAMES, ms };
  });
  const middle = rounds.sort((a, b) => a.bytes - b.bytes)[2]!;
  console.log(`${name}: ${middle.bytes.toFixed(1)} bytes, ${middle.ms.toFixed(4)} ms per call`);
}

const { made, view } = fakePass();
let turn = 0;
const kept: unknown[] = [];
perCall('control, one object with one list', () => void (kept[turn++ % 4] = { a: [turn] }));
perCall('draw', () => {
  // The eye moves through the pages, so that their order changes as well.
  view.eye[0] = (turn++ % 400) - 20;
  made.draw(view, textures);
});
perCall('drawDepth', () => made.drawDepth(view as never));
