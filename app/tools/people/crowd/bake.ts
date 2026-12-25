// Builds everybody in the streets and the player from the `humans` repository:
//   HUMANS=<path to humans> bun tools/people/crowd/bake.ts [--keep <dir>]
// writes public/people/crowd/crowd.bin (middle and far levels, props, animals, rest rigs),
// crowd-near.bin (the finest level, loaded when somebody comes close), clips.bin (motion) and
// player/<body>.bin. `--keep` leaves the intermediate files, which preview-cast.ts draws.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import {
  CROWD_FILE_VERSION,
  type CrowdManifest,
  type PieceRange,
  type ShapePieces,
} from '../../../src/render/avatars/crowd-format';
import { ANIMALS } from './animal-pieces';
import { CROWD_SHAPES, PLAYER_SHAPES, type ShapeRequest } from './cast';
import { createPacker, type Packer } from './pack';
import { PROPS } from './prop-pieces';
import type { BakedShape } from './shape-pieces';
import { bakeOcclusion, createProbe } from './shape-probe';

const APP = resolve(import.meta.dirname, '../../..');
const PEOPLE = resolve(APP, 'public/people');
const HUMANS = resolve(process.env.HUMANS ?? resolve(APP, '../../../humans'));
const SHAPE_PROCESSES = 4;
const NO_SIZES = { vertices: 0, indices: 0, vertexBytes: 0, indexBytes: 0 };

async function run(...command: string[]): Promise<void> {
  const code = await Bun.spawn(command, { stdout: 'inherit', stderr: 'inherit' }).exited;
  if (code !== 0) throw new Error(`${command.join(' ')} failed`);
}

async function bakeShapes(dir: string, shapes: ShapeRequest[]): Promise<void> {
  const request = `${dir}/request.json`;
  writeFileSync(request, JSON.stringify(shapes));
  const exporter = resolve(import.meta.dirname, '../humans/export.py');
  await run(`${HUMANS}/.venv/bin/python`, exporter, HUMANS, request, dir);
  const waiting = shapes.map(s => s.key);
  const work = async (): Promise<void> => {
    for (let key = waiting.shift(); key; key = waiting.shift())
      await run('bun', resolve(import.meta.dirname, 'shape-pieces.ts'), dir, request, key);
  };
  await Promise.all(Array.from({ length: SHAPE_PROCESSES }, work));
}

const readPieces = (dir: string, key: string): BakedShape =>
  JSON.parse(readFileSync(`${dir}/${key}.pieces.json`, 'utf8')) as BakedShape;

function packFile(manifest: CrowdManifest, rigs: number[], packed: ReturnType<Packer['finish']>) {
  let json = JSON.stringify(manifest);
  json += ' '.repeat((4 - (json.length % 4)) % 4);
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length);
  const rigBytes = Buffer.from(new Float32Array(rigs).buffer);
  const text = Buffer.from(json, 'latin1');
  return Buffer.concat([length, text, rigBytes, packed.vertices, packed.indices]);
}

/** Things to carry and dogs. */
function packThings(base: Packer): Pick<CrowdManifest, 'props' | 'animals'> {
  const props: CrowdManifest['props'] = {};
  for (const [name, build] of Object.entries(PROPS)) {
    const piece = build();
    bakeOcclusion(piece, createProbe([piece]));
    props[name] = base.add(piece);
  }
  const animals: CrowdManifest['animals'] = {};
  for (const [name, build] of Object.entries(ANIMALS)) {
    const { piece, bones } = build();
    bakeOcclusion(piece, createProbe([piece]));
    animals[name] = { piece: base.add(piece), bones };
  }
  return { props, animals };
}

function packCrowd(dir: string): void {
  const base = createPacker(0, 0);
  const rigs: number[] = [];
  const baked = CROWD_SHAPES.map(({ key }) => readPieces(dir, key));
  const coarse = baked.map(({ bones, parts }) => {
    rigs.push(...bones.flat());
    return Object.fromEntries(
      Object.entries(parts).map(([name, [, ...rest]]) => [name, rest.map(p => base.add(p))]),
    );
  });
  const things = packThings(base);
  const packed = base.finish();
  const near = createPacker(packed.sizes.vertices, packed.sizes.indices);
  const shapes = baked.map(({ chestM, parts }, i): ShapePieces => {
    const levels = Object.entries(parts).map(([name, [finest]]): [string, PieceRange[]] => {
      const nearest = near.add(finest!);
      return [name, [nearest, ...coarse[i]![name]!]];
    });
    const { key, heightM } = CROWD_SHAPES[i]!;
    return { key, heightM, chestM, parts: Object.fromEntries(levels) };
  });
  const packedNear = near.finish();
  const manifest: CrowdManifest = {
    version: CROWD_FILE_VERSION,
    base: packed.sizes,
    near: packedNear.sizes,
    shapes,
    ...things,
  };
  const file = packFile(manifest, rigs, packed);
  const nearFile = Buffer.concat([packedNear.vertices, packedNear.indices]);
  writeFileSync(`${PEOPLE}/crowd/crowd.bin`, file);
  writeFileSync(`${PEOPLE}/crowd/crowd-near.bin`, nearFile);
  console.log('crowd.bin', file.length, packed.sizes);
  console.log('crowd-near.bin', nearFile.length, packedNear.sizes);
}

function packPlayer(dir: string, { key, heightM }: ShapeRequest): void {
  const { bones, chestM, parts } = readPieces(dir, key);
  const packer = createPacker(0, 0);
  const ranges = Object.fromEntries(
    Object.entries(parts).map(([name, [piece]]) => [name, [packer.add(piece!)]]),
  );
  const packed = packer.finish();
  const manifest: CrowdManifest = {
    version: CROWD_FILE_VERSION,
    base: packed.sizes,
    near: NO_SIZES,
    shapes: [{ key, heightM, chestM, parts: ranges }],
    props: {},
    animals: {},
  };
  const file = packFile(manifest, bones.flat(), packed);
  writeFileSync(`${PEOPLE}/player/${key.replace('player-', '')}.bin`, file);
  console.log(key, file.length, packed.sizes);
}

async function main(): Promise<void> {
  await MeshoptEncoder.ready;
  const at = process.argv.indexOf('--keep');
  const kept = at > 0 ? resolve(process.argv[at + 1]!) : null;
  const dir = kept ?? mkdtempSync(`${tmpdir()}/bell-people-`);
  mkdirSync(dir, { recursive: true });
  mkdirSync(`${PEOPLE}/player`, { recursive: true });
  await bakeShapes(dir, [...CROWD_SHAPES, ...PLAYER_SHAPES]);
  packCrowd(dir);
  for (const shape of PLAYER_SHAPES) packPlayer(dir, shape);
  for (const file of ['clips.bin', 'moves.bin'])
    copyFileSync(`${dir}/${file}`, `${PEOPLE}/${file}`);
  if (!kept) rmSync(dir, { recursive: true });
}

await main();
