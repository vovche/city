// Builds the cars modelled in code into public/assets/cars and lists them in the manifest:
//   bun tools/cars/modern/build.ts [id …]
// Needs ffmpeg with libwebp. No outside models or pictures are used.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { writeCarGlb } from '../glb-write';
import { buildMesh } from '../mesh';
import { boundsOf } from '../soup';
import { JETTA } from './jetta';
import { PASSAT } from './passat';
import { COMBI } from './combi';
import { ENYAQ } from './enyaq';
import { INSTER } from './inster';
import { JIMNY } from './jimny';
import { atlasFor } from './atlas';
import type { Ink } from './art';
import { mirrored, patch, plate, type P2 } from './details';
import { loft, profileOf } from './loft';
import { MICROLINO } from './microlino';
import { SMART } from './smart';
import { BLACK, HEADLAMP } from './soup';
import type { Design, Kit } from './types';

export const DESIGNS: Record<string, Design> = {
  jetta: JETTA,
  inster: INSTER,
  enyaq: ENYAQ,
  jimny: JIMNY,
  microlino: MICROLINO,
  smart: SMART,
  'octavia-combi': COMBI,
  'passat-b3': PASSAT,
};

const CREDITS = 'Original model of the game, made in code by app/tools/cars/modern';
const OUTPUT = join(import.meta.dir, '../../../public/assets/cars');
/** Baked occlusion stays gentle: a smooth body shows every blotch of it. */
const OCCLUSION_DARKEST = 0.78;
/** The player's plate is drawn larger than the legal 0.52 × 0.11 m, to be read from behind. */
const OWN_PLATE_M = { width: 0.7, height: 0.157 };
const PLATE_M = { width: 0.52, height: 0.115 };
const RIM: Ink = [20, 22, 26];
const round = (value: number): number => Math.round(value * 1000) / 1000;

export async function buildDesign(id: string, gamePlate = 'ГЕРОЙ 01') {
  const design = DESIGNS[id];
  if (!design) throw new Error(`no design ${id}`);
  const { shape } = design;
  const profile = profileOf(shape);
  const soup = loft(profile);
  const atlas = atlasFor(design, profile, gamePlate);
  const { front, rear, side } = atlas;
  const kit: Kit = {
    soup,
    shape,
    front,
    rear,
    side,
    patch: (end, corners, look, lift) => patch(soup, profile, end, corners, look, lift),
    roundHeadlights(x, y, radius) {
      const segments = 16;
      for (const centre of [-x, x]) {
        const at = (u: number, v: number): [number, number, number] => [
          u,
          v,
          profile.face('front', u, v) - 0.009,
        ];
        const rim = (i: number) => {
          const angle = (i / segments) * Math.PI * 2;
          return at(centre + radius * Math.cos(angle), y + radius * Math.sin(angle));
        };
        for (let i = 0; i < segments; i++)
          soup.tri([at(centre, y), rim(i), rim(i + 1)], [0, 0, -1], HEADLAMP);
      }
    },
    both(picture, points, ink) {
      picture.poly(points, ink);
      picture.poly(
        points.map(([x, y]): P2 => [-x, y]),
        ink,
      );
    },
    lamp(end, corners, look, rim = 0.022) {
      const mid = [0, 1].map(i => corners.reduce((sum, p) => sum + p[i]!, 0) / 4);
      const grown = corners.map((p): P2 => [
        p[0] + Math.sign(p[0] - mid[0]!) * rim,
        p[1] + Math.sign(p[1] - mid[1]!) * rim,
      ]);
      kit.both(end === 'front' ? front : rear, grown, RIM);
      patch(soup, profile, end, corners, BLACK, 0.004);
      patch(soup, profile, end, mirrored(corners), BLACK, 0.004);
      patch(soup, profile, end, corners, look);
      patch(soup, profile, end, mirrored(corners), look);
    },
  };
  design.dress(kit);
  const size = design.ownPlate ? OWN_PLATE_M : PLATE_M;
  const plateTriangles = (['front', 'rear'] as const)
    .flatMap(end =>
      plate(profile, end, design.plates[end], size.width, size.height, design.plates.bumperDepth),
    )
    // The renderer lays the plates of the game over `plate` parts; the player's own is a picture.
    .map(triangle => (design.ownPlate ? { ...triangle, part: 'gloss' as const } : triangle));
  const triangles = [...soup.triangles, ...plateTriangles].map(atlas.place);
  const mesh = await buildMesh(triangles, OCCLUSION_DARKEST);
  const glb = writeCarGlb(id, mesh, atlas.encode());
  const { min, max } = boundsOf(triangles);
  const { wheel, axles, length } = shape;
  const axle = (d: number, x: number) => ({
    x,
    z: round(d - length / 2),
    radius: wheel.radius,
    width: wheel.width,
  });
  const row = {
    id,
    name: design.name,
    file: `${id}.glb`,
    kind: design.kind,
    role: design.role,
    ...(design.weight ? { weight: design.weight } : {}),
    length: round(max[2] - min[2]),
    width: round(max[0] - min[0]),
    height: round(max[1]),
    triangles: mesh.levels[0]!.indices.length / 3,
    bytes: glb.length,
    sha256: createHash('sha256').update(glb).digest('hex'),
    credits: CREDITS,
    levels: mesh.levels.map(({ indices }) => indices.length / 3),
    paint: design.paint.map(v => round(v / 255)),
    wheels: {
      front: axle(axles[0], wheel.track),
      rear: axle(axles[1], wheel.rearTrack ?? wheel.track),
    },
  };
  return { row, glb };
}

if (import.meta.main) {
  const only = process.argv.slice(2);
  const path = join(OUTPUT, 'manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as {
    models: Record<string, unknown>[];
  };
  for (const [i, id] of Object.keys(DESIGNS).entries()) {
    if (only.length > 0 && !only.includes(id)) continue;
    const { row, glb } = await buildDesign(id, `ГЕРОЙ 0${(i % 9) + 1}`);
    writeFileSync(join(OUTPUT, row.file), glb);
    const at = manifest.models.findIndex(model => model.id === id);
    if (at < 0) manifest.models.push(row);
    else manifest.models[at] = row;
    console.log(id, row.levels, `${glb.length} B`, row.length, row.width, row.height);
  }
  const options = await resolveConfig(path);
  writeFileSync(path, await format(JSON.stringify(manifest), { ...options, filepath: path }));
}
