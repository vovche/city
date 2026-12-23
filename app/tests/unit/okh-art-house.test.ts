import { expect, test } from 'bun:test';
import { AssetContainer } from '@babylonjs/core/assetContainer';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Scene } from '@babylonjs/core/scene';
import catalog from '../../public/assets/okh-nb3/catalog.json';
import { layerBit } from '../../src/render/layers';
import { HOUSE_GLSL } from '../../src/render/okh-art/house-style';
import type { ArtLod } from '../../src/render/okh-art/catalog';
import { createBatch } from '../../src/render/okh-art/model-batch';
import type { CityArt } from '../../src/render/okh-art/textures';

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as const;

/** Builds Babylon meshes from the shipped GLB bytes (positions, normals, both UVs). */
async function shipped(scene: Scene, url: string) {
  const bytes = await Bun.file('public/assets/okh-nb3/' + url).arrayBuffer();
  const jsonLength = new DataView(bytes).getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength)));
  const read = (index: number) => {
    const acc = gltf.accessors[index];
    const view = gltf.bufferViews[acc.bufferView];
    const start = 28 + jsonLength + (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const Type = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[
      acc.componentType as 5126
    ];
    const length = acc.count * COMPONENTS[acc.type as keyof typeof COMPONENTS];
    return new Type(bytes.slice(start, start + length * Type.BYTES_PER_ELEMENT));
  };
  const group = new AssetContainer(scene);
  for (const { primitives } of gltf.meshes) {
    for (const prim of primitives) {
      const source = gltf.materials[prim.material];
      const mesh = new Mesh(source.name, scene);
      const data = new VertexData();
      data.positions = read(prim.attributes.POSITION);
      data.normals = read(prim.attributes.NORMAL);
      data.uvs = read(prim.attributes.TEXCOORD_0);
      data.uvs2 = read(prim.attributes.TEXCOORD_1);
      data.indices = Array.from(read(prim.indices));
      data.applyToMesh(mesh);
      const material = new PBRMaterial(source.name, scene);
      material.albedoColor.fromArray(source.pbrMetallicRoughness.baseColorFactor);
      mesh.material = material;
      group.meshes.push(mesh);
      group.materials.push(material);
    }
  }
  group.removeAllFromScene();
  return group;
}

async function build(kind: 'house' | 'station', level: number, matrices: Matrix[]) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const texture = new Texture(null, scene);
  texture.isReady = () => true;
  const art = {
    watch(_key: string, apply: (t: Texture) => void) {
      apply(texture);
      return () => {};
    },
  } as unknown as CityArt;
  const lod = catalog.objects.house.lods[level] as ArtLod;
  const batch = createBatch(
    scene,
    art,
    kind + '/' + level,
    lod,
    'night',
    (s, url) => shipped(s, url),
    () => {},
  );
  for (let i = 0; i < 100 && !batch.available(); i++) await Bun.sleep(2);
  expect(batch.available()).toBe(true);
  batch.place(matrices);
  const mesh = (name: string) =>
    scene.meshes.find(m => m.name === `hero/nb3/${kind}/${level}/${name}`) as Mesh | undefined;
  const styles = (name: string) =>
    Array.from(mesh(name)!.getVertexBuffer('houseStyle')!.getData() as Float32Array);
  const close = () => {
    batch.dispose();
    const left = scene.meshes.length;
    engine.dispose();
    return left;
  };
  return { batch, mesh, styles, close };
}

const at = (x: number, z: number) => Matrix.RotationY(0.4).setTranslation(new Vector3(x, 1, z));
const rows = (data: number[]) =>
  Array.from({ length: data.length / 4 }, (_, i) => data.slice(i * 4, i * 4 + 4).join());

test('one house keeps its style across LODs, reordering and removal', async () => {
  const street = Array.from({ length: 200 }, (_, i) => at(i * 13.37 - 900, (i % 7) * 21.11 - 60));
  const near = await build('house', 0, street);
  const base = rows(near.styles('blue'));
  for (const name of ['sill', 'joint', 'roof']) expect(rows(near.styles(name))).toEqual(base);
  near.batch.place([street[5]!, street[2]!]);
  expect(rows(near.styles('blue'))).toEqual([base[5]!, base[2]!]);
  near.close();
  for (const level of [1, 2]) {
    const far = await build('house', level, street);
    expect(rows(far.styles('blue'))).toEqual(base);
    far.close();
  }
  const colours = new Map<string, number>();
  for (const row of base) {
    const rgb = row.split(',').slice(0, 3).join();
    colours.set(rgb, (colours.get(rgb) ?? 0) + 1);
  }
  expect(colours.size).toBe(3);
  expect(Math.max(...colours.values())).toBeGreaterThan(100);
  expect(new Set(base.map(r => r.split(',')[3])).size).toBeGreaterThan(3);
});

test('only house accent and roof materials are styled', async () => {
  const house = await build('house', 0, [at(1, 2)]);
  const defines = (name: string) =>
    (house.mesh(name)!.material as ShaderMaterial).options.defines.join();
  expect(defines('blue')).toContain('ACCENT');
  expect(defines('roof')).toContain('ROOF');
  for (const name of ['oak', 'frame', 'silicate', 'glass'])
    expect(defines(name)).not.toContain('STYLED');
  house.close();
  const station = await build('station', 0, [at(1, 2)]);
  expect(station.mesh('gas')).toBeUndefined();
  expect(station.mesh('blue')!.getVertexBuffer('houseStyle')).toBeFalsy();
  station.close();
});

test('near LODs add one anchored gas pipe clear of openings, lit by the wall bake', async () => {
  for (const level of [0, 1]) {
    const house = await build('house', level, [at(1, 2), at(30, 2)]);
    const gas = house.mesh('gas')!;
    expect(gas.thinInstanceCount).toBe(2);
    expect(gas.isPickable).toBe(false);
    expect(gas.layerMask).toBe(layerBit('buildings'));
    const p = gas.getVerticesData('position')!;
    for (let box = 0; box < p.length; box += 24 * 3) {
      const v = [0, 1, 2].map(axis => Array.from({ length: 24 }, (_, i) => p[box + i * 3 + axis]!));
      const [x0, y0, z0] = v.map(a => Math.min(...a));
      const [x1, y1] = v.map(a => Math.max(...a));
      expect(z0).toBeCloseTo(4);
      expect(Math.max(Math.abs(x0!), Math.abs(x1!))).toBeLessThanOrEqual(4.47);
      // Door surround, then the two window + shutter groups; all end below y = 2.81.
      if (y0! < 2.81) expect(x1).toBeLessThan(-2.26);
      expect(y1).toBeLessThan(3.1);
    }
    const uv2 = gas.getVerticesData('uv2')!;
    expect(uv2.every((n, i) => n === uv2[i % 2])).toBe(true);
    expect(house.close()).toBe(0);
  }
  const far = await build('house', 2, [at(1, 2)]);
  expect(far.mesh('gas')).toBeUndefined();
  far.close();
});

test('painted trim gets filtered dentils and corner checks matching the shipped teeth', async () => {
  // LOD0 has geometric teeth (joint, unpainted); the painted pattern sits exactly behind them.
  const house = await build('house', 0, [at(1, 2)]);
  const joint = house.mesh('joint')!;
  const p = joint.getVerticesData('position')!;
  let teeth = 0;
  for (let i = 0; i < p.length; i += 3) {
    const [x, y, z] = [p[i]!, p[i + 1]!, p[i + 2]!];
    if (y < 3 || Math.abs(z) < 4.04) continue;
    teeth++;
    const phase = (((x + 5) / 0.2) % 1) - 0.5;
    expect(Math.abs(phase)).toBeCloseTo(0.25, 3);
    expect(Math.abs(y - 3.31)).toBeCloseTo(0.06, 3);
  }
  expect(teeth).toBeGreaterThan(100);
  expect((joint.material as ShaderMaterial).options.defines.join()).not.toContain('PAINT');
  house.close();
  const paint = HOUSE_GLSL.split('#ifdef PAINT')[1]!.split('#else')[0]!;
  expect(paint).toContain('fwidth(');
  expect(paint).toContain('(s+span)/.2');
  expect(paint).toContain('(p.y-.55)/.308');
});
