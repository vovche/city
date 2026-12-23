import { expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import type { WorldJson } from '../../src/app/world-json';
import { TileBudget } from '../../src/render/tile-budget';
import { loadWorld } from '../../src/render/world';

for (const [installMs, extraMs] of [
  [1, 0],
  [2, 0],
  [1, 1],
] as const) {
  test(`publication (${installMs} ms), release and other work (${extraMs} ms) limit earlier binds`, async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      new FreeCamera('camera', Vector3.Zero(), scene).layerMask = 0;
      const json = {
        source: { exporter: 'osm-okhtyrka@0.1' },
        spawn: { x: 0, z: 0 },

        render: {},
      } as unknown as WorldJson;
      const chunks = ['b', 'c'].map(id => ({
        id,
        glbUrl: '/' + id + '.glb',
        farUrl: '/' + id + '-far.glb',
        centre: [1, 0] as [number, number],
      }));
      const world = await loadWorld(
        scene,
        { glbUrl: '/first.glb', json, hash: null, chunks },
        () => {},
        () => {},
        {
          decodeTile: null,
          importMeshes: (async (url: string) => ({
            meshes: Array.from({ length: 3 }, (_, i) => {
              const mesh = MeshBuilder.CreateBox('static/okhtyrka/' + url + i, {}, scene);
              mesh.material = new PBRMaterial(url + i, scene);
              return mesh;
            }),
          })) as never,
        },
      );
      let time = 0;
      const budget = () =>
        new TileBudget(scene, () => 3, {
          now: () => time,
          nextFrame: async () => {
            throw Error('unexpected wait');
          },
        });
      const load = (id: string, variant: 'near' | 'far', cost = 0) =>
        world.loadCityChunk!(id, variant, {
          budget: budget(),
          isCurrent: () => true,
          prepare: async () => () => {
            time += cost;
          },
        });
      expect(await load('b', 'near')).toBe(true);
      expect(await load('c', 'far')).toBe(true);
      scene.render();
      const old = world.chunkMeshes.get('c')![0]!;
      old.onDisposeObservable.addOnce(() => time++);
      expect(await load('c', 'near', installMs)).toBe(true);
      expect(old.isDisposed()).toBe(true);
      expect(time).toBe(installMs + 1);
      if (extraMs)
        budget().charge(null, () => {
          time += extraMs;
        });
      const calls: string[] = [];
      scene.onBeforeRenderObservable.addOnce(() => {
        for (const id of ['b', 'c']) {
          for (const [i, mesh] of world.chunkMeshes.get(id)!.entries()) {
            const material = mesh.material!;
            const freeze = material.freeze.bind(material);
            material.freeze = () => {
              calls.push(id + i);
              time++;
              freeze();
            };
            material.onBindObservable.notifyObservers(mesh);
          }
        }
      });
      scene.render();
      expect(calls).toEqual(installMs + extraMs === 1 ? ['b0'] : []);
      expect(budget().checkpoint()).toBeUndefined();
      expect(world.unloadChunk('c')).toBe(true);
      scene.render();
      expect(calls).toEqual(['b0', 'b1', 'b2']);
      scene.render();
      expect(calls).toEqual(['b0', 'b1', 'b2']);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
}
