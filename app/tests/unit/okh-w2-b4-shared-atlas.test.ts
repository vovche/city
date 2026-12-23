// OKH-W2-B4 (B4 + D21): identical atlases are external files; the client keeps one GPU texture per atlas.
import { afterAll, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import type { WorldJson } from '../../src/app/world-json';
import { atlasUrlResolver } from '../../src/render/shared-textures';
import { loadWorld, type WorldSource } from '../../src/render/world';

const engine = new NullEngine();
const scene = new Scene(engine);
new FreeCamera('cam', new Vector3(0, 0, -10), scene);
afterAll(() => {
  scene.dispose();
  engine.dispose();
});

const ATLAS = 'atlases/0e718a4df460350d.webp';

/** A tile as the glTF loader leaves it: its own Texture per atlas, url = data:<blob root><uri>. */
function fakeImporter(calls: Record<string, unknown>[] = []) {
  return (async (url: string, _scene: Scene, options: Record<string, unknown>) => {
    calls.push(options);
    const root = `blob:http://x/${url}/`;
    const texture = new Texture(null, scene);
    texture.updateURL(`data:${root}${ATLAS}`);
    const material = new PBRMaterial(`kit_atlas_${url}`, scene);
    material.albedoTexture = texture;
    const mesh = MeshBuilder.CreateBox(`m_${url}`, {}, scene);
    mesh.material = material;
    return { meshes: [mesh] };
  }) as never;
}

const json = { spawn: { x: 0, z: 0 }, render: { chunks: [] } } as unknown as WorldJson;
const source = (): WorldSource => ({
  glbUrl: '/t/first.glb',
  json,
  hash: null,
  chunks: ['a', 'b', 'c'].map((id, i) => ({
    id,
    glbUrl: `/t/${id}.glb`,
    centre: [i * 100, 0] as const,
  })),
});

const atlasTextures = (): Texture[] =>
  scene.textures.filter(t => /atlases\//.test((t as Texture).url ?? '')) as Texture[];

describe('shared atlas textures', () => {
  test('tiles that import the same atlas share one Texture; it lives until the last tile goes', async () => {
    const calls: Record<string, unknown>[] = [];
    const world = await loadWorld(
      scene,
      source(),
      () => {},
      () => {},
      { importMeshes: fakeImporter(calls) },
    );
    expect(atlasTextures()).toHaveLength(1);
    await world.loadChunk('a');
    await world.loadChunk('b');
    await world.loadChunk('c');
    // first + three tiles imported four Textures; one survives
    expect(atlasTextures()).toHaveLength(1);
    const shared = atlasTextures()[0]!;
    const users = scene.materials.filter(m => (m as PBRMaterial).albedoTexture === shared);
    expect(users.length).toBeGreaterThanOrEqual(4);

    world.unloadChunk('a');
    world.unloadChunk('b');
    expect(atlasTextures()).toEqual([shared]);
    // every import asked the loader to map the relative atlas uri next to the tile
    const hook = (calls[0]!.pluginOptions as { gltf: { preprocessUrlAsync: unknown } }).gltf;
    expect(typeof hook.preprocessUrlAsync).toBe('function');
  });

  test('a later tile after the shared texture was released builds a fresh one', async () => {
    const world = await loadWorld(
      scene,
      source(),
      () => {},
      () => {},
      { importMeshes: fakeImporter() },
    );
    await world.loadChunk('a');
    expect(atlasTextures().length).toBe(1);
    const before = atlasTextures()[0]!;
    before.dispose();
    await world.loadChunk('b');
    const now = atlasTextures();
    expect(now).toHaveLength(1);
    expect(now[0]).not.toBe(before);
  });
});

describe('atlasUrlResolver', () => {
  test('maps the relative atlas uri next to the tile, whatever the blob root is', async () => {
    const resolve = atlasUrlResolver('https://bell.example/okhtyrka/okhtyrka-5_5.glb?v=abc');
    expect(await resolve(`blob:https://bell.example/1234-uuid/${ATLAS}`)).toBe(
      `https://bell.example/okhtyrka/${ATLAS}`,
    );
    expect(await resolve('blob:https://bell.example/x/other.bin')).toBe(
      'blob:https://bell.example/x/other.bin',
    );
  });

  test('relative tile urls stay relative', async () => {
    expect(await atlasUrlResolver('/okhtyrka/t.glb')(`blob:x/${ATLAS}`)).toBe(`/okhtyrka/${ATLAS}`);
  });
});
