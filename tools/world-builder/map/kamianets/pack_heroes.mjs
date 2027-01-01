// Packs the full landmark models of a finished package with meshopt, as tile_world.mjs packs its tiles, and
// writes their new sizes and hashes into heroes.json.
//
//   bun kamianets/pack_heroes.mjs <package>
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const city = process.argv[2];
if (!city) throw new Error('usage: pack_heroes.mjs <package>');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.ERROR))
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.encoder': MeshoptEncoder,
    'meshopt.decoder': MeshoptDecoder,
  });

const list = join(city, 'heroes.json');
const doc = JSON.parse(readFileSync(list, 'utf8'));
let before = 0;
let after = 0;
for (const { full } of doc.heroes) {
  const file = join(city, full.url);
  const model = await io.readBinary(readFileSync(file));
  if (
    model
      .getRoot()
      .listExtensionsUsed()
      .some(e => e.extensionName === 'EXT_meshopt_compression')
  )
    continue;
  // 16 bits are under a millimetre on a house and a centimetre on the longest town wall.
  await model.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16 }));
  const packed = await io.writeBinary(model);
  before += full.bytes;
  after += packed.byteLength;
  writeFileSync(file, packed);
  full.bytes = packed.byteLength;
  full.sha256 = createHash('sha256').update(packed).digest('hex');
}
writeFileSync(list, `${JSON.stringify(doc, null, 2)}\n`);
console.log(`heroes packed: ${(before / 1e6).toFixed(1)} -> ${(after / 1e6).toFixed(1)} MB`);
