import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import '../../src/render/babylon-side-effects';
import { shareAtlasTextures } from '../../src/render/shared-textures';
import { importChunk } from '../../src/render/world-import';

const uri = 'atlases/0123456789abcdef.png';
function tile(broken: boolean) {
  const json = JSON.stringify({
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    nodes: [{ children: [1] }, { mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    accessors: [{ componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [0, 0, 0] }],
    materials: [
      {
        name: 'road_minor',
        pbrMetallicRoughness: broken ? { baseColorTexture: { index: 0 } } : {},
      },
    ],
    images: [{ uri }],
    textures: [{ source: 0 }],
  });
  const bytes = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4));
  const glb = new Uint8Array(20 + bytes.length);
  new Uint32Array(glb.buffer, 0, 5).set([0x46546c67, 2, glb.length, bytes.length, 0x4e4f534a]);
  glb.set(bytes, 20);
  return glb;
}

for (const [url, mode] of [
  ['/okhtyrka/okhtyrka-1_2.glb', 'eager'],
  ['/__bell-dev/bake/test/okhtyrka/region-1_2-far.glb?v=1', 'staged'],
  ['/custom/static.glb', 'staged'],
] as const) {
  test(`failed GLB releases only its own partial import and can retry: ${url}`, async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const resident = new PBRMaterial('resident', scene);
      const atlas = new Texture(null, scene);
      atlas.url = uri;
      resident.albedoTexture = atlas;
      shareAtlasTextures(scene, [resident]);
      const counts = () => [
        scene.meshes.length,
        scene.transformNodes.length,
        scene.geometries.length,
        scene.materials.length,
        scene.textures.length,
      ];
      let hero: Mesh | undefined;
      let heroMaterial: PBRMaterial | undefined;
      const baseline = counts();
      baseline[0] = 1;
      baseline[3] = scene.materials.length + 1;
      const load = (broken: boolean) =>
        importChunk(
          scene,
          url,
          null,
          () => {},
          {
            decodeTile: null,
            importMeshes: (_, target, options) => {
              const gltf = options!.pluginOptions!.gltf!;
              gltf.preprocessUrlAsync = async path => {
                await Promise.resolve();
                if (!hero) {
                  hero = new Mesh('hero', scene);
                  heroMaterial = new PBRMaterial('hero', scene);
                  hero.material = heroMaterial;
                }
                throw Error('missing ' + path);
              };
              return ImportMeshAsync(tile(broken), target, options);
            },
          },
          undefined,
          mode,
        );
      const samples = [];
      for (let i = 0; i < 2; i++) {
        await expect(load(true)).rejects.toThrow('missing ' + uri);
        samples.push(counts());
        expect(scene.meshes).toContain(hero!);
        expect(hero!.material).toBe(heroMaterial!);
        expect(scene.materials).toContain(heroMaterial!);
        expect(scene.textures).toContain(atlas);
        expect(resident.albedoTexture).toBe(atlas);
      }
      const retry = await load(false);
      expect(retry.meshes).toHaveLength(2);
      expect(retry.materials.map(m => m.name)).toEqual(['road_minor']);
      expect(samples).toEqual([baseline, baseline]);
    } finally {
      engine.dispose();
    }
  }, 3000);
}

test('failure keeps borrowed resources and a new texture adopted by a live material', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const resident = new PBRMaterial('resident', scene);
    const mesh = new Mesh('resident', scene);
    mesh.material = resident;
    const borrowed = new Texture(null, scene);
    let adopted: Texture | undefined;
    const failure = Error('interrupted');
    const pending = importChunk(scene, '/okhtyrka/region-1_2.glb', null, () => {}, {
      decodeTile: null,
      importMeshes: async (_, target, options) => {
        const gltf = options!.pluginOptions!.gltf!;
        gltf.onMeshLoaded?.(mesh);
        gltf.onMaterialLoaded?.(resident);
        gltf.onTextureLoaded?.(borrowed);
        adopted = new Texture(null, target);
        gltf.onTextureLoaded?.(adopted);
        resident.albedoTexture = adopted;
        throw failure;
      },
    });
    await expect(pending).rejects.toBe(failure);
    expect(mesh.isDisposed()).toBe(false);
    expect(scene.materials).toContain(resident);
    expect(scene.textures).toContain(borrowed);
    expect(scene.textures).toContain(adopted!);
  } finally {
    engine.dispose();
  }
});
