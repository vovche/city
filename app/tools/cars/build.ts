// Rebuilds public/assets/cars from the downloaded originals (addresses in CARS-CREDITS.txt):
//   bun tools/cars/build.ts <directory with <id>.glb originals> [id …]
// Needs ffmpeg with libwebp. The originals are data: nothing in them is ever executed.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildAtlas, type Atlas } from './atlas';
import { core, CORE_MATERIAL, doorGaps, GAP_MATERIAL, PLATE_MATERIAL, plates } from './details';
import { readSourceCar } from './gltf-read';
import { writeCarGlb } from './glb-write';
import { buildMesh, type ModelTriangle } from './mesh';
import { RECIPES, type PartRule, type Range, type Recipe, type Wheel } from './recipes';
import { BUS_RECIPES } from './recipes-buses';
import { areaNormal, boundsOf, centre, components, gameTriangles, type Triangle } from './soup';
import { visibleOnly } from './visibility';

const OUTPUT = join(import.meta.dir, '../../public/assets/cars');
const ALL: Record<string, Recipe> = { ...RECIPES, ...BUS_RECIPES };

/** Picture area per sheet area, 1/m², below which a triangle shows only a line of the picture. */
const SMEARED_BELOW = 0.0064;

function isSmeared(triangle: Triangle): boolean {
  if (triangle.image < 0) return false;
  const [a, b, c] = triangle.corners.map(({ uv }) => uv) as [number, number][];
  const drawn = (b![0] - a![0]) * (c![1] - a![1]) - (b![1] - a![1]) * (c![0] - a![0]);
  return Math.abs(drawn) < Math.hypot(...areaNormal(triangle)) * SMEARED_BELOW;
}

const inside = (value: number, range?: Range): boolean =>
  !range || (value >= range[0] && value <= range[1]);

function ruleFor(rules: readonly PartRule[], triangle: Triangle): PartRule | undefined {
  const [x, y, z] = centre(triangle);
  return rules.find(
    rule =>
      (!rule.material || rule.material.test(triangle.material)) &&
      inside(Math.abs(x), rule.x) &&
      inside(y, rule.y) &&
      inside(z, rule.z) &&
      (!rule.smeared || isSmeared(triangle)),
  );
}

/** Baked wheels: every loose piece that lies inside a wheel's cylinder. The game adds its own. */
function withoutWheels(triangles: Triangle[], wheels: readonly Wheel[]): Triangle[] {
  const slack = 0.06;
  return components(triangles)
    .filter(piece => {
      const { min, max } = boundsOf(piece);
      return !wheels.some(
        ({ x, z, radius, width }) =>
          min[1] > -slack &&
          max[1] < radius * 2 + slack &&
          min[2] > z - radius - slack &&
          max[2] < z + radius + slack &&
          Math.min(Math.abs(min[0]), Math.abs(max[0])) > x - width - slack,
      );
    })
    .flat();
}

function modelTriangle(triangle: Triangle, rule: PartRule, atlas: Atlas): ModelTriangle {
  const { corners, image, material } = triangle;
  const textured = image >= 0 && !rule.colour;
  const middle = [0, 1].map(i => (corners[0].uv[i]! + corners[1].uv[i]! + corners[2].uv[i]!) / 3);
  const uvOf = ([u, v]: [number, number]): [number, number] => {
    if (material === PLATE_MATERIAL) return atlas.plate(u, v);
    if (!textured) return atlas.swatch(rule.part === 'body' ? 'paint' : 'plain');
    return atlas.place(image, u - Math.floor(middle[0]!), v - Math.floor(middle[1]!));
  };
  return {
    ...triangle,
    corners: corners.map(({ p, n, uv }) => ({ p, n, uv: uvOf(uv) })) as ModelTriangle['corners'],
    part: rule.part === 'sheet' ? 'body' : (rule.part as ModelTriangle['part']),
    colour: rule.colour ?? [1, 1, 1],
  };
}

const ADDED_RULES: PartRule[] = [
  { material: new RegExp(`^${CORE_MATERIAL}$`), part: 'trim', colour: [0.02, 0.02, 0.02] },
  { material: new RegExp(`^${GAP_MATERIAL}$`), part: 'trim', colour: [0.05, 0.05, 0.05] },
  { material: new RegExp(`^${PLATE_MATERIAL}$`), part: 'plate' },
];

export async function buildCar(id: string, original: Uint8Array, plate: string) {
  const recipe = ALL[id];
  if (!recipe) throw new Error(`no recipe for ${id}`);
  const source = readSourceCar(original);
  const everything = gameTriangles(source, { ...recipe, drop: recipe.ground });
  const { min, max } = boundsOf(everything);
  const kept = withoutWheels(
    everything.filter(triangle => ruleFor(recipe.rules, triangle)?.part !== 'drop'),
    [recipe.front, recipe.rear],
  );
  const rules = [...ADDED_RULES, ...recipe.rules];
  const body = visibleOnly([...kept, ...core(boundsOf(kept))]);
  const zoned = body.map(triangle => {
    const { part } = ruleFor(rules, triangle)!;
    return { ...triangle, zone: part === 'body' || part === 'sheet' ? part : ('kept' as const) };
  });
  const atlas = buildAtlas(recipe, source.images, zoned, plate);
  const triangles = [...body, ...doorGaps(body, recipe.seams), ...plates(body, recipe)].map(
    triangle => modelTriangle(triangle, ruleFor(rules, triangle)!, atlas),
  );
  const mesh = await buildMesh(triangles);
  const glb = writeCarGlb(id, mesh, atlas.webp);
  const size = [0, 1, 2].map(i => Math.round((max[i]! - min[i]!) * 1000) / 1000);
  return { recipe, mesh, atlas, glb, size };
}

if (import.meta.main) {
  const [directory, ...only] = process.argv.slice(2);
  if (!directory) throw new Error('usage: bun tools/cars/build.ts <originals directory> [id …]');
  const path = join(OUTPUT, 'manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as {
    plates: { values: string[] };
    models: Record<string, unknown>[];
  };
  for (const [i, model] of manifest.models.entries()) {
    const id = String(model.id);
    // Cars modelled in code have their own tool, modern/build.ts.
    if (!ALL[id]) continue;
    if (only.length > 0 && !only.includes(id)) continue;
    const original = new Uint8Array(readFileSync(join(directory, `${id}.glb`)));
    const { recipe, mesh, glb } = await buildCar(id, original, manifest.plates.values[i]!);
    writeFileSync(join(OUTPUT, `${id}.glb`), glb);
    Object.assign(model, {
      triangles: mesh.levels[0]!.indices.length / 3,
      levels: mesh.levels.map(({ indices }) => indices.length / 3),
      paint: recipe.paint,
      wheels: { front: recipe.front, rear: recipe.rear },
      bytes: glb.length,
      sha256: createHash('sha256').update(glb).digest('hex'),
    });
    console.log(id, model.levels, `${Math.round(glb.length / 1000)} kB`);
  }
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
}
