// Converts bell's exported world package (dist/world) into the school.glb the Vysoke site loads
// (building, yard, doors; its trees are the city's own). Run with node; the
// glTF tooling comes from the bell checkout, so the game gains no dependency:
//   node app/tools/school/convert.mjs ../bell
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const bell = resolve(process.argv[2] ?? '../bell');
const out = join(dirname(fileURLToPath(import.meta.url)), '../../public/assets/school-vysoke');
const require = createRequire(join(bell, 'package.json'));
const load = name => import(pathToFileURL(require.resolve(name)).href);
const core = await load('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await load('@gltf-transform/extensions');
const { prune, reorder } = await load('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await load('meshoptimizer');
const draco = (await load('draco3d')).default;
await MeshoptEncoder.ready;

const { Document, NodeIO } = core;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco.createDecoderModule(),
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
});

/** Spatial cell of the big groups, metres: keeps frustum culling useful without many draws. */
const CELL_M = 40;
const STOREY_M = 3.6;

const hash = bytes => createHash('sha1').update(bytes).digest('hex').slice(0, 12);

function transform(out3, m, x, y, z, w) {
  out3[0] = m[0] * x + m[4] * y + m[8] * z + m[12] * w;
  out3[1] = m[1] * x + m[5] * y + m[9] * z + m[13] * w;
  out3[2] = m[2] * x + m[6] * y + m[10] * z + m[14] * w;
}

async function build(files) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('school');
  const materials = new Map();
  const textures = new Map();
  const buckets = new Map();
  const doors = new Map();

  const texture = source => {
    const image = source.getImage();
    const key = hash(image);
    let copy = textures.get(key);
    if (!copy) {
      copy = doc.createTexture(key).setImage(image).setMimeType(source.getMimeType());
      textures.set(key, copy);
    }
    return copy;
  };

  const material = source => {
    const base = source.getBaseColorTexture();
    const bump = source.getNormalTexture();
    const emissive = source.getEmissiveFactor();
    const mode = source.getAlphaMode();
    const flat = !base && !bump && mode === 'OPAQUE' && emissive.every(v => v === 0);
    const key = flat
      ? 'flat'
      : JSON.stringify([
          base && hash(base.getImage()),
          bump && hash(bump.getImage()),
          source.getBaseColorFactor(),
          emissive,
          mode,
        ]);
    let entry = materials.get(key);
    if (!entry) {
      const copy = doc
        .createMaterial(flat ? 'flat' : `m${materials.size}`)
        .setDoubleSided(true)
        .setMetallicFactor(0)
        .setRoughnessFactor(1);
      if (!flat) {
        copy
          .setBaseColorFactor(source.getBaseColorFactor())
          .setEmissiveFactor(emissive)
          .setAlphaMode(mode)
          .setAlphaCutoff(source.getAlphaCutoff());
        if (base) copy.setBaseColorTexture(texture(base));
        if (bump) copy.setNormalTexture(texture(bump)).setNormalScale(source.getNormalScale());
        const from = [source.getBaseColorTextureInfo(), source.getNormalTextureInfo()];
        [copy.getBaseColorTextureInfo(), copy.getNormalTextureInfo()].forEach((info, i) => {
          if (!info || !from[i]) return;
          info.setWrapS(from[i].getWrapS()).setWrapT(from[i].getWrapT());
        });
      }
      entry = { material: copy, flat, textured: !!(base || bump), key };
      materials.set(key, entry);
    }
    return entry;
  };

  for (const file of files) {
    const source = await io.read(join(bell, 'dist/world', file));
    for (const node of source.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      const parent = node.getParentNode();
      const door = parent?.getName().startsWith('door/') ? parent : null;
      // Door leaves stay in their hinge's frame, so the game can swing them.
      const matrix = door ? node.getMatrix() : node.getWorldMatrix();
      for (const prim of mesh.listPrimitives()) {
        const from = prim.getMaterial();
        const entry = material(from);
        const position = prim.getAttribute('POSITION');
        const normal = prim.getAttribute('NORMAL');
        const colour = prim.getAttribute('COLOR_0');
        const set = from.getBaseColorTextureInfo()?.getTexCoord() ?? 0;
        const uv = entry.textured ? prim.getAttribute(`TEXCOORD_${set}`) : null;
        const count = position.getCount();
        const points = new Float32Array(count * 3);
        const normals = new Float32Array(count * 3);
        const uvs = uv ? new Float32Array(count * 2) : null;
        const colours = entry.flat || colour ? new Float32Array(count * 4) : null;
        const factor = entry.flat ? from.getBaseColorFactor() : [1, 1, 1, 1];
        const v = [0, 0, 0, 1];
        const p = [0, 0, 0];
        const centre = [0, 0, 0];
        for (let i = 0; i < count; i++) {
          position.getElement(i, v);
          transform(p, matrix, v[0], v[1], v[2], 1);
          points.set(p, i * 3);
          for (let a = 0; a < 3; a++) centre[a] += p[a] / count;
          normal.getElement(i, v);
          transform(p, matrix, v[0], v[1], v[2], 0);
          const length = Math.hypot(...p) || 1;
          normals.set([p[0] / length, p[1] / length, p[2] / length], i * 3);
          if (uvs) {
            const t = uv.getElement(i, [0, 0]);
            uvs.set(t, i * 2);
          }
          if (colours) {
            const c = [1, 1, 1, 1];
            if (colour) colour.getElement(i, c);
            colours.set([c[0] * factor[0], c[1] * factor[1], c[2] * factor[2], 1], i * 4);
          }
        }
        const index = prim.getIndices();
        const indices = index ? Array.from(index.getArray()) : [...Array(count).keys()];
        const group = door
          ? door.getName()
          : `${node.getName().startsWith('static/yard/') ? 'yard' : 'building'}/${Math.floor(
              (centre[1] + 0.3) / STOREY_M,
            )}_${Math.floor(centre[0] / CELL_M)}_${Math.floor(centre[2] / CELL_M)}`;
        if (door) doors.set(door.getName(), door);
        const key = `${group}|${entry.key}|${colours ? 'c' : ''}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            group,
            entry,
            points: [],
            normals: [],
            uvs: [],
            colours: [],
            indices: [],
            n: 0,
          };
          buckets.set(key, bucket);
        }
        for (const i of indices) bucket.indices.push(i + bucket.n);
        bucket.n += count;
        bucket.points.push(points);
        bucket.normals.push(normals);
        if (uvs) bucket.uvs.push(uvs);
        if (colours) bucket.colours.push(colours);
      }
    }
  }

  const join32 = parts => {
    const all = new Float32Array(parts.reduce((n, part) => n + part.length, 0));
    let at = 0;
    for (const part of parts) {
      all.set(part, at);
      at += part.length;
    }
    return all;
  };
  const accessor = (type, array) =>
    doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const hinges = new Map();
  for (const [name, door] of doors) {
    const hinge = doc
      .createNode(name)
      .setTranslation(door.getWorldTranslation())
      .setRotation(door.getWorldRotation());
    scene.addChild(hinge);
    hinges.set(name, hinge);
  }
  let n = 0;
  for (const bucket of buckets.values()) {
    const prim = doc
      .createPrimitive()
      .setMaterial(bucket.entry.material)
      .setAttribute('POSITION', accessor('VEC3', join32(bucket.points)))
      .setAttribute('NORMAL', accessor('VEC3', join32(bucket.normals)))
      .setIndices(accessor('SCALAR', new Uint32Array(bucket.indices)));
    if (bucket.uvs.length) prim.setAttribute('TEXCOORD_0', accessor('VEC2', join32(bucket.uvs)));
    if (bucket.colours.length)
      prim.setAttribute('COLOR_0', accessor('VEC4', join32(bucket.colours)));
    const name = `${bucket.group}/${n++}`;
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
    const hinge = hinges.get(bucket.group);
    if (hinge) hinge.addChild(node);
    else scene.addChild(node);
  }
  await doc.transform(prune(), reorder({ encoder: MeshoptEncoder }));
  // Lossless: bell stacks floors millimetres apart, which quantized positions would fold together.
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const file = join(out, 'school.glb');
  await io.write(file, doc);
  console.log(file, buckets.size, 'primitives', materials.size, 'materials');
}

await build(['school.glb']);
