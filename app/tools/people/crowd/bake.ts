// Builds the crowd from the MakeHuman bodies in public/people/bodies:
//   bun tools/people/crowd/bake.ts
// writes public/people/crowd/crowd.bin (levels 1 and 2, hair, hats, clothes, props, animals, rest
// rigs) and crowd-near.bin (level 0, loaded when somebody comes close). Needs neither Blender nor
// the source packs. Look at the pieces with `--preview <file.ppm>`.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import {
  CROWD_FILE_VERSION,
  REGION,
  type CrowdManifest,
  type PieceRange,
  type VariantPieces,
} from '../../../src/render/avatars/crowd-format';
import { PEOPLE_VARIANTS, type PeopleVariant } from '../../../src/render/avatars/people-variants';
import { ANIMALS } from './animal-pieces';
import { readBody, type Body } from './body-glb';
import { buildBody, type BodyPieces } from './body-pieces';
import { buildHair, FAR_HAIR, NEAR_HAIR } from './hair-pieces';
import { buildGlasses, buildHat, buildHeadphones } from './hat-pieces';
import { measureHead } from './head-map';
import { join, type Piece } from './mesh-kit';
import { buildBackpack, buildSkirt } from './outfit-pieces';
import { createPacker, type Packer } from './pack';
import { render, type View } from './preview';
import { PROPS } from './prop-pieces';
import { bakeOcclusion, createProbe } from './shape-probe';
import { HAIR_FOR, HATS_FOR } from './wardrobe-table';

const PEOPLE = resolve(import.meta.dirname, '../../../public/people');
const NOTHING: PieceRange = { first: 0, count: 0 };
const SKIRT_FLARE = 0.34;

const shade = (piece: Piece): void => bakeOcclusion(piece, createProbe([piece]));
const readVariant = (id: number): Body =>
  readBody(readFileSync(resolve(PEOPLE, `bodies/body-${String(id).padStart(2, '0')}.glb`)));

function fittedParts(
  variant: PeopleVariant,
  body: BodyPieces,
  packer: Packer,
): VariantPieces['parts'] {
  const head = measureHead(body.near, body.face);
  const parts: VariantPieces['parts'] = {};
  for (const style of HAIR_FOR[variant.category])
    parts[style] = [
      packer.add(buildHair(style, body, head, NEAR_HAIR)),
      packer.add(buildHair(style, body, head, FAR_HAIR)),
    ];
  for (const hat of HATS_FOR[variant.category])
    parts[hat] = [
      packer.add(buildHat(hat, head, NEAR_HAIR)),
      packer.add(buildHat(hat, head, FAR_HAIR)),
    ];
  if (!variant.category.endsWith('irl') && variant.category !== 'boy')
    parts.glasses = [packer.add(buildGlasses(body, head)), NOTHING];
  if (variant.category.startsWith('teen'))
    parts.headphones = [packer.add(buildHeadphones(head)), NOTHING];
  if (!variant.category.startsWith('old')) {
    const pack = packer.add(buildBackpack(body));
    parts.backpack = [pack, pack];
  }
  if (variant.gender === 0 && variant.outfit !== 'female_elegantsuit01') {
    for (const [name, region] of [
      ['dress', REGION.shirt],
      ['skirt', REGION.accent],
    ] as const)
      parts[name] = [
        packer.add(buildSkirt(body, region, SKIRT_FLARE, NEAR_HAIR)),
        packer.add(buildSkirt(body, region, SKIRT_FLARE, FAR_HAIR)),
      ];
  }
  return parts;
}

async function main(): Promise<void> {
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const base = createPacker(0, 0);
  const rigs: number[] = [];
  const near: Piece[] = [];
  const variants: VariantPieces[] = [];
  const views: View[] = [];
  for (const variant of PEOPLE_VARIANTS) {
    const source = readVariant(variant.id);
    const body = buildBody(source, shade);
    for (const bone of source.rest) rigs.push(...bone.position, ...bone.rotation);
    near.push(body.near);
    variants.push({
      body: [NOTHING, base.add(body.mid), base.add(body.far)],
      parts: fittedParts(variant, body, base),
    });
    const height = body.face.headTop;
    const hair = buildHair(
      HAIR_FOR[variant.category][0]!,
      body,
      measureHead(body.near, body.face),
      NEAR_HAIR,
    );
    for (const piece of [body.near, body.mid])
      views.push({ piece: join(piece, hair), yaw: -0.5, centre: [0, height / 2, 0], height: 1.95 });
    console.log(`${variant.id} ${variant.category} ${body.near.triangles.length / 3} triangles`);
  }
  const props: CrowdManifest['props'] = {};
  for (const [name, build] of Object.entries(PROPS)) {
    const piece = build();
    shade(piece);
    const range = base.add(piece);
    props[name] = [range, range];
  }
  const animals: CrowdManifest['animals'] = {};
  for (const [name, build] of Object.entries(ANIMALS)) {
    const { piece, bones } = build();
    shade(piece);
    const range = base.add(piece);
    animals[name] = { pieces: [range, range], bones };
  }
  const packed = base.finish();
  const nearPacker = createPacker(packed.sizes.vertices, packed.sizes.indices);
  near.forEach((piece, i) => {
    variants[i]!.body[0] = nearPacker.add(piece);
  });
  const packedNear = nearPacker.finish();

  const manifest: CrowdManifest = {
    version: CROWD_FILE_VERSION,
    base: packed.sizes,
    near: packedNear.sizes,
    variants,
    props,
    animals,
  };
  let json = JSON.stringify(manifest);
  json += ' '.repeat((4 - (json.length % 4)) % 4);
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length);
  const file = Buffer.concat([
    length,
    Buffer.from(json, 'latin1'),
    Buffer.from(new Float32Array(rigs).buffer),
    packed.vertices,
    packed.indices,
  ]);
  writeFileSync(resolve(PEOPLE, 'crowd/crowd.bin'), file);
  const nearFile = Buffer.concat([packedNear.vertices, packedNear.indices]);
  writeFileSync(resolve(PEOPLE, 'crowd/crowd-near.bin'), nearFile);
  console.log(
    'crowd.bin',
    file.length,
    packed.sizes,
    'crowd-near.bin',
    nearFile.length,
    packedNear.sizes,
  );

  const at = process.argv.indexOf('--preview');
  if (at > 0) writeFileSync(process.argv[at + 1]!, render(views, 240, 14));
}

await main();
