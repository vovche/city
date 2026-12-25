// Everything one body can wear at every level of detail. Runs in a process of its own:
//   bun shape-pieces.ts <dir of export.py> <request.json> <shape key>
// and leaves <key>.pieces.json beside the input, because baking light takes a while per body.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { REGION } from '../../../src/render/avatars/crowd-format';
import { BONE } from '../../../src/render/avatars/people-bones';
import type { ShapeRequest } from './cast';
import { measureFace, plainBrows, plainEyes } from './face';
import { buildHat } from './hat-pieces';
import { measureHead } from './head-map';
import { CROWD_LEVELS, kindOf, PLAYER_LEVELS, simplify } from './levels';
import { dot, join, smoothNormals, type Piece, type Vec3 } from './mesh-kit';
import { readShape } from './shape-file';
import { bakeOcclusion, createProbe } from './shape-probe';
import { NEAR_CAP } from './skull-cap';

export interface BakedShape {
  bones: Vec3[];
  chestM: number;
  parts: Record<string, Piece[]>;
}

/** Hats of the town that `humans` has not got. */
const OWN_HATS: Record<string, readonly ('wreath' | 'scarf' | 'flatcap')[]> = {
  womanSlim: ['wreath'],
  teenGirl: ['wreath'],
  girl: ['wreath'],
  oldWoman: ['scarf'],
  oldMan: ['flatcap'],
};
/** What stands in the light of everything else: the first of each that the body has. */
const DRESSED = [['head'], ['tee', 'shirt'], ['jeans', 'skirt'], ['sneakers']];
const ROUGH_OCCLUDER = 500;
/** Light is baked on this coarse a mesh and spread over the full one: it is soft anyway. */
const LIGHT_TRIANGLES = 700;
const LIGHT_NEIGHBOURS = 4;
/** Dark nostrils and lips would grow into stains in the coarser levels. */
const FACE_DARKEST = 0.74;

/** Gives every vertex of `to` the light of the nearest ones that face the same way. */
function lightFrom(from: Piece, to: Piece): void {
  for (const v of to.vertices) {
    const near: { away: number; shade: number }[] = [];
    for (const other of from.vertices) {
      const [x, y, z] = [other.p[0] - v.p[0], other.p[1] - v.p[1], other.p[2] - v.p[2]];
      const turned = 1 - dot(other.n, v.n);
      const away = x * x + y * y + z * z + turned * turned * 4e-4;
      const last = near[LIGHT_NEIGHBOURS - 1];
      if (last && away >= last.away) continue;
      if (last) near.pop();
      near.push({ away, shade: other.shade });
      near.sort((a, b) => a.away - b.away);
    }
    let sum = 0;
    let light = 0;
    for (const { away, shade } of near) {
      const weight = 1 / (away + 1e-6);
      sum += weight;
      light += weight * shade;
    }
    v.shade *= light / sum;
  }
}

function bakeShape(dir: string, { key, detail, parts }: ShapeRequest): BakedShape {
  const shape = readShape(dir, key);
  const { bones } = shape;
  const crowd = detail === 'crowd';
  const levels = crowd ? CROWD_LEVELS : PLAYER_LEVELS;
  const head = shape.parts.get('head')!;
  const face = measureFace(head.eyes!, head.piece);

  const finest = new Map<string, Piece>();
  for (const { name } of parts) {
    const dense = shape.parts.get(name)!.piece;
    finest.set(name, simplify(dense, levels[kindOf(name)][0]!, bones));
  }
  const map = measureHead(finest.get('head')!, face);
  for (const hat of (crowd && OWN_HATS[key]) || []) finest.set(hat, buildHat(hat, map, NEAR_CAP));

  const worn = DRESSED.map(names => names.find(name => finest.has(name))!);
  const rough = worn.map(name => simplify(finest.get(name)!, ROUGH_OCCLUDER, bones));
  const out: BakedShape['parts'] = {};
  for (const [name, near] of finest) {
    const kind = kindOf(name);
    const others = rough.filter((_, i) => {
      const other = kindOf(worn[i]!);
      return other !== kind && !(kind === 'shoes' && other === 'bottom');
    });
    const plain = simplify(near, crowd ? LIGHT_TRIANGLES : LIGHT_TRIANGLES * 2, bones);
    const light = structuredClone(plain);
    bakeOcclusion(light, createProbe([...others, plain]));
    lightFrom(light, near);
    if (kind === 'head') for (const v of near.vertices) v.shade = Math.max(v.shade, FACE_DARKEST);
    const [, ...coarser] = levels[kind];
    const pieces = [near, ...coarser.map(target => structuredClone(simplify(near, target, bones)))];
    if (name === 'head') {
      for (const v of pieces.at(-1)!.vertices) if (crowd && v.tint === REGION.lips) v.mix = 0;
      if (crowd)
        out[name] = pieces.map((piece, lod) =>
          join(piece, plainEyes(face, lod > 0), ...(lod > 0 ? [plainBrows(face)] : [])),
        );
      else out[name] = [join(near, smoothNormals(head.eyes!))];
      continue;
    }
    out[name] = pieces;
  }
  const chestM = (bones[BONE.spine_03]![1] + bones[BONE.upperarm_l]![1]) / 2;
  return { bones, chestM, parts: out };
}

const [dir, request, key] = process.argv.slice(2) as [string, string, string];
await MeshoptSimplifier.ready;
const shapes = JSON.parse(readFileSync(request, 'utf8')) as ShapeRequest[];
const baked = bakeShape(
  dir,
  shapes.find(s => s.key === key)!,
);
writeFileSync(`${dir}/${key}.pieces.json`, JSON.stringify(baked));
