import { expect, test } from 'bun:test';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { AssetContainer } from '@babylonjs/core/assetContainer';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { LoadedWorld } from '../../src/render/world';
import type { CityArt } from '../../src/render/okh-art/textures';
import { createCityModels } from '../../src/render/okh-art/models';
import { STANDIN_PREFIX, type StandinPart } from '../../src/render/okh-art/site-proxies';

for (const [index, z] of [10, 40, 80].entries())
  for (const houses of [1, 2])
    test(`LOD${index} keeps the antenna drawn once (${houses > 1 ? 'merged' : 'direct'})`, async () => {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      new FreeCamera('camera', Vector3.Zero(), scene);
      const wall = new StandardMaterial('brick', scene);
      const metal = new StandardMaterial('metal_antenna', scene);
      const bodies = [];
      const antennas = [];
      for (let i = 0; i < houses; i++) {
        const name = `static/okhtyrka/nb3/house/${i * 100}/0/${z * 100}/0`;
        const body = CreateBox(name, {}, scene);
        body.material = wall;
        bodies.push(body);
        const antenna = CreateBox(name + '.001', {}, scene);
        antenna.material = metal;
        antennas.push(antenna);
      }
      const world = {
        staticMeshes: [...bodies, ...antennas],
        meshRevision: 0,
        outdoorRevision: 0,
      } as unknown as LoadedWorld;
      const bindings: ((t: Texture) => void)[] = [];
      const lods = [0, 1, 2].map(i => ({
        url: `${i}.glb`,
        materials: { brick: 'paint' },
        lights: { night: 'lamp' },
      }));
      const art = {
        quality: 'low',
        catalog: { objects: { house: { lods } } },
        watch(key: string, apply: (t: Texture) => void) {
          bindings.push(apply);
          return () => {};
        },
      } as unknown as CityArt;
      const urls: string[] = [];
      const models = createCityModels(
        scene,
        art,
        () => world,
        'night',
        async (_, url) => {
          urls.push(String(url));
          const group = new AssetContainer(scene);
          const source = CreateBox('brick', {}, scene);
          source.setVerticesData('uv2', source.getVerticesData('uv')!);
          source.material = new PBRMaterial('brick', scene);
          group.meshes.push(source);
          group.materials.push(source.material);
          group.removeAllFromScene();
          return group;
        },
      );
      const tick = () => scene.onBeforeRenderObservable.notifyObservers(scene);
      tick();
      await Bun.sleep(1);
      const tex = new Texture(null, scene);
      tex.isReady = () => true;
      for (const bind of bindings) bind(tex);
      for (let i = 0; i < 4; i++) tick();
      // A busy machine compiles the stand-in's shader later; the game looks again every 125 ms.
      const drawn = () =>
        scene.meshes.some(m => m.name.startsWith(STANDIN_PREFIX) && m.isEnabled());
      for (let i = 0; i < 20 && houses > 1 && !drawn(); i++) {
        await Bun.sleep(50);
        tick();
      }

      expect(scene.meshes.some(m => m.name === `hero/nb3/house/${index}/brick`)).toBe(true);
      expect(bodies.every(m => m.visibility === 0)).toBe(true);
      const standins = scene.meshes.filter(m => m.name.startsWith(STANDIN_PREFIX) && m.isEnabled());
      const merged: StandinPart[] = standins.flatMap(m => m.metadata.okhStandin.parts);
      for (const antenna of antennas) {
        const proxied = merged.filter(p => p.live && p.sourceId === antenna.uniqueId).length;
        expect(proxied).toBe(houses > 1 ? 1 : 0);
        expect(antenna.visibility + proxied).toBe(1);
      }
      models.dispose();
      expect([...bodies, ...antennas].every(m => m.visibility === 1)).toBe(true);
      expect(scene.meshes.some(m => m.name.startsWith(STANDIN_PREFIX))).toBe(false);
      engine.dispose();
    });
