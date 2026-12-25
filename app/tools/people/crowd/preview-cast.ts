// Draws baked people without a browser, to look at the pieces while changing the bake:
//   bun tools/people/crowd/preview-cast.ts <dir kept by bake.ts> <out.ppm> [level] [shape part,part …]…
// Without shapes: everybody in clothes picked in turn, front and three-quarter view, then faces.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { CROWD_SHAPES, PLAYER_SHAPES } from './cast';
import { kindOf } from './levels';
import { join } from './mesh-kit';
import { render, type View } from './preview';
import type { BakedShape } from './shape-pieces';

const [dir, out, level = '0', ...asked] = process.argv.slice(2) as [string, string, ...string[]];
const lod = Number(level);
const read = (key: string): BakedShape =>
  JSON.parse(readFileSync(`${dir}/${key}.pieces.json`, 'utf8')) as BakedShape;

const people: [key: string, parts: string[]][] = [];
for (let i = 0; i < asked.length; i += 2) people.push([asked[i]!, asked[i + 1]!.split(',')]);
if (people.length === 0)
  [...CROWD_SHAPES, ...PLAYER_SHAPES].forEach(({ key, parts }, n) => {
    if (!existsSync(`${dir}/${key}.pieces.json`)) return;
    const pick = (kind: string): string[] => {
      const names = parts
        .map(p => p.name)
        .filter(name => kindOf(name) === kind && !name.endsWith('-hat'));
      return names.length > 0 ? [names[n % names.length]!] : [];
    };
    people.push([key, ['head', ...['top', 'bottom', 'shoes', 'hair'].flatMap(pick)]]);
  });

const views: View[] = [];
for (const [key, parts] of people) {
  const { parts: pieces, bones } = read(key);
  const piece = join(...parts.map(p => pieces[p]![Math.min(lod, pieces[p]!.length - 1)]!));
  const top = Math.max(...pieces.head![0]!.vertices.map(v => v.p[1]));
  console.log(key, parts.join(), piece.triangles.length / 3);
  views.push({ piece, yaw: -0.35, centre: [0, top / 2, 0], height: top * 1.12 });
  views.push({ piece, yaw: 2.6, centre: [0, top / 2, 0], height: top * 1.12 });
  const face: [number, number, number] = [0, bones[6]![1] + 0.09, 0];
  views.push({ piece, yaw: -0.35, centre: face, height: 0.36 });
}
writeFileSync(out, render(views, 330, 6));
