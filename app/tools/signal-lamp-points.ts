// Where the map's traffic lights really stand and look, read from the built tiles, so that the
// game's working lamps sit exactly on the painted ones. Run after a map rebuild that moves them:
// bun app/tools/signal-lamp-points.ts (needs `bun install` in map/), then prettier on the file.
import { join } from 'node:path';
import { NodeIO } from '../../map/node_modules/@gltf-transform/core';
import { ALL_EXTENSIONS } from '../../map/node_modules/@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

const TILES = join(import.meta.dir, '../public/okhtyrka');
/** Height of the green square on its pole, as map/generator draws it, m. */
const GREEN_M = 2.72;

interface Cluster {
  x: number;
  y: number;
  z: number;
  count: number;
}

await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

const poles: Cluster[] = [];
const greens: Cluster[] = [];
/** Flat normals of the green squares' corners; their sign is of no use (winding). */
const flats: { x: number; z: number; nx: number; nz: number }[] = [];

function gather(into: Cluster[], x: number, y: number, z: number): void {
  let at = into.find(c => Math.hypot(c.x / c.count - x, c.z / c.count - z) < 1);
  if (!at) into.push((at = { x: 0, y: 0, z: 0, count: 0 }));
  at.x += x;
  at.y += y;
  at.z += z;
  at.count++;
}

for (const file of new Bun.Glob('okhtyrka-*_?.glb').scanSync(TILES)) {
  const doc = await io.read(join(TILES, file));
  for (const node of doc.getRoot().listNodes()) {
    const m = node.getWorldMatrix();
    for (const part of node.getMesh()?.listPrimitives() ?? []) {
      const name = part.getMaterial()?.getName();
      const into = name === 'traffic_pole' ? poles : name === 'traffic_green' ? greens : null;
      const positions = into && part.getAttribute('POSITION');
      if (!into || !positions) continue;
      const v: number[] = [];
      const corners: [number, number][] = [];
      for (let i = 0; i < positions.getCount(); i++) {
        positions.getElement(i, v);
        const [x, y, z] = v as [number, number, number];
        const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
        const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
        gather(into, wx, m[1] * x + m[5] * y + m[9] * z + m[13], wz);
        if (into === greens) corners.push([wx, wz]);
      }
      // The widest pair of corners of one square gives its direction.
      for (const [ax, az] of corners) {
        const mates = corners.filter(([bx, bz]) => Math.hypot(bx - ax, bz - az) < 0.4);
        const [bx, bz] = mates.reduce((a, b) =>
          Math.hypot(b[0] - ax, b[1] - az) > Math.hypot(a[0] - ax, a[1] - az) ? b : a,
        );
        const width = Math.hypot(bx - ax, bz - az);
        if (width > 0.1)
          flats.push({ x: ax, z: az, nx: (bz - az) / width, nz: -(bx - ax) / width });
      }
    }
  }
}

const round = (v: number): number => Math.round(v * 1000) / 1000;
const lamps = greens.flatMap(green => {
  const x = green.x / green.count;
  const z = green.z / green.count;
  const pole = poles.find(p => Math.hypot(p.x / p.count - x, p.z / p.count - z) < 0.6);
  if (!pole) return [];
  const px = pole.x / pole.count;
  const pz = pole.z / pole.count;
  const flat = flats.find(n => Math.hypot(n.x - x, n.z - z) < 0.3);
  if (!flat) return [];
  // The squares stand just in front of the pole, on the side they look to.
  const sign = (x - px) * flat.nx + (z - pz) * flat.nz < 0 ? -1 : 1;
  return [
    {
      x: round(px),
      z: round(pz),
      ground: round(green.y / green.count - GREEN_M),
      nx: round(flat.nx * sign),
      nz: round(flat.nz * sign),
    },
  ];
});
lamps.sort((a, b) => a.x - b.x || a.z - b.z);
await Bun.write(
  join(import.meta.dir, '../src/traffic/signal-lamp-points.json'),
  JSON.stringify(lamps),
);
console.log(lamps.length, 'signal heads');
