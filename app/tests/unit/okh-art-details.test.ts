import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, describe, expect, it } from 'bun:test';
import { classifyMesh } from '../../src/render/layer-families';
import type { Quality } from '../../src/render/quality-levels';
import { createCityDetails } from '../../src/render/okh-art/details';
import type { CityArt } from '../../src/render/okh-art/textures';
import type { LoadedWorld } from '../../src/render/world';
import { layerBit } from '../../src/render/layers';

type Rect = [x0: number, z0: number, x1: number, z1: number, y?: number];

const engines: NullEngine[] = [];
afterEach(() => engines.splice(0).forEach(e => e.dispose()));

function setup(quality: Quality = 'film') {
  const engine = new NullEngine();
  engines.push(engine);
  const scene = new Scene(engine);
  const camera = new FreeCamera('c', new Vector3(0, 2, 0), scene);
  let watches = 0;
  const fetched: string[] = [];
  const art = {
    quality,
    catalog: {
      textures: new Proxy({}, { get: () => ({ metres: 1, pivotUV: [0.5, 0.9] }) }),
    },
    watch(key: string, apply: (t: RawTexture) => void) {
      watches++;
      fetched.push(key);
      apply(RawTexture.CreateRGBATexture(new Uint8Array(4), 1, 1, scene));
      return () => watches--;
    },
  };
  const world = {
    chunkMeshes: new Map<string, Mesh[]>(),
    chunkVariants: new Map<string, 'near' | 'far'>(),
    staticMeshes: [] as Mesh[],
    meshRevision: 0,
    outdoorRevision: 0,
  };
  let current: typeof world | null = world;
  const details = createCityDetails(
    scene,
    art as unknown as CityArt,
    () => current as unknown as LoadedWorld | null,
    { budgetMs: Infinity },
  );
  const frame = () => {
    camera.getViewMatrix(true);
    scene.onBeforeRenderObservable.notifyObservers(scene);
  };
  function load(id: string, meshes: Mesh[], variant: 'near' | 'far' = 'near') {
    world.chunkMeshes.set(id, meshes);
    world.chunkVariants.set(id, variant);
    world.staticMeshes = [...world.chunkMeshes.values()].flat();
    world.meshRevision++;
  }
  function unload(id: string) {
    world.chunkMeshes.get(id)!.forEach(m => m.dispose());
    world.chunkMeshes.delete(id);
    world.chunkVariants.delete(id);
    world.staticMeshes = [...world.chunkMeshes.values()].flat();
    world.meshRevision++;
  }
  function instances() {
    const out: { key: string; p: Vector3 }[] = [];
    for (const mesh of scene.meshes as Mesh[]) {
      if (!mesh.name.startsWith('city-detail/') || !mesh.isEnabled()) continue;
      const data = mesh._thinInstanceDataStorage.matrixData!;
      for (let i = 0; i < mesh.thinInstanceCount; i++)
        out.push({
          key: mesh.name.slice('city-detail/'.length),
          p: new Vector3(data[i * 16 + 12], data[i * 16 + 13], data[i * 16 + 14]),
        });
    }
    return out;
  }
  function detailMeshes() {
    return scene.meshes.filter(m => m.name.startsWith('city-detail/'));
  }
  return {
    scene,
    camera,
    art,
    details,
    frame,
    load,
    unload,
    instances,
    detailMeshes,
    drop: () => (current = null),
    watches: () => watches,
    fetched,
  };
}

/** Horizontal rectangles; `reverse` flips triangle order without changing the surface. */
function surface(scene: Scene, material: string, rects: Rect[], reverse = false) {
  const positions: number[] = [],
    indices: number[] = [];
  for (const [x0, z0, x1, z1, y = 0] of rects) {
    const n = positions.length / 3;
    positions.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
    const quad = [n, n + 1, n + 2, n, n + 2, n + 3];
    indices.push(...(reverse ? [n + 2, n + 3, n, n + 1, n + 2, n] : quad));
  }
  const mesh = new Mesh('static/okhtyrka/' + material, scene);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.applyToMesh(mesh);
  mesh.material = scene.getMaterialByName(material) ?? new StandardMaterial(material, scene);
  return mesh;
}

const sorted = (list: { key: string; p: Vector3 }[]) =>
  list.map(i => `${i.key} ${i.p.x.toFixed(2)} ${i.p.y.toFixed(2)} ${i.p.z.toFixed(2)}`).sort();
const plants = /grass|dandelion|plantain|mugwort|reed/;
const decals = /chip|fatigue|pothole/;

describe('city ground details', () => {
  it('plants only on vegetation ground, deterministically', () => {
    const run = (reverse: boolean) => {
      const t = setup();
      t.load('a', [surface(t.scene, 'green_grass', [[-40, -40, 40, 40, 3]], reverse)]);
      t.frame();
      return t.instances();
    };
    const a = run(false);
    expect(a.length).toBeGreaterThan(200);
    expect(a.every(i => plants.test(i.key) && Math.abs(i.p.x) <= 40 && Math.abs(i.p.z) <= 40)).toBe(
      true,
    );
    expect(a.every(i => i.p.y > 2.9 && i.p.y <= 3)).toBe(true);
    expect(sorted(run(true))).toEqual(sorted(a));
  });

  it('grows dry fallow in low clumps with bare gaps, stable across qualities', () => {
    const t = setup();
    t.load('a', [surface(t.scene, 'ground_field_3', [[-200, -200, 200, 200]])]);
    const at = (q: Quality) => {
      t.art.quality = q;
      t.frame();
      return t.instances();
    };
    const film = at('film');
    expect(film.every(i => /grass|plantain/.test(i.key))).toBe(true);
    // Share of empty 10 m blocks around the camera: even scatter leaves almost none.
    const blocks = new Map<string, number>();
    for (let x = -6; x < 6; x++) for (let z = -6; z < 6; z++) blocks.set(`${x}/${z}`, 0);
    for (const { p } of film) {
      const key = `${Math.floor(p.x / 10)}/${Math.floor(p.z / 10)}`;
      if (blocks.has(key)) blocks.set(key, blocks.get(key)! + 1);
    }
    const counts = [...blocks.values()];
    const total = counts.reduce((a, b) => a + b, 0);
    expect(counts.filter(n => n === 0).length / counts.length).toBeGreaterThan(0.15);
    expect(Math.max(...counts)).toBeGreaterThan(6);
    // Never more than the even 0.42 per 2.5 m cell it replaced.
    expect(total).toBeGreaterThan(200);
    expect(total).toBeLessThan(0.42 * (120 / 2.5) ** 2);
    console.log('fallow', { total, empty: counts.filter(n => n === 0).length, film: film.length });
    const all = new Set(sorted(film));
    expect(sorted(at('low')).every(i => all.has(i))).toBe(true);
  });

  it('keeps plants off roads, water and roofed footprints but ignores overhead wires', () => {
    const t = setup();
    t.load('a', [
      surface(t.scene, 'green_grass', [[-40, -40, 40, 40]]),
      surface(t.scene, 'road_minor', [[-4, -40, 4, 40, 0.05]]),
      surface(t.scene, 'water', [[10, -40, 20, 40, 0.1]]),
      surface(t.scene, 'roof_slate', [[-30, -30, -15, -15, 6]]),
      surface(t.scene, 'wire', [[25, -40, 35, 40, 7]]),
    ]);
    t.frame();
    const p = t
      .instances()
      .filter(i => plants.test(i.key))
      .map(i => i.p);
    expect(p.some(v => v.x > 25 && v.x < 35)).toBe(true);
    expect(p.filter(v => Math.abs(v.x) < 4.1)).toEqual([]);
    expect(p.filter(v => v.x > 9.7 && v.x < 20.3)).toEqual([]);
    expect(p.filter(v => v.x > -30 && v.x < -15 && v.z > -30 && v.z < -15)).toEqual([]);
  });

  it('puts road wear inside asphalt and away from markings', () => {
    const t = setup();
    t.load('a', [
      surface(t.scene, 'road_service', [[-6, -100, 6, 100]]),
      surface(t.scene, 'road_marking', [[-0.1, -100, 0.1, 100, 0.02]]),
    ]);
    t.frame();
    const all = t.instances();
    expect(all.length).toBeGreaterThan(3);
    expect(all.every(i => decals.test(i.key))).toBe(true);
    expect(all.every(i => Math.abs(i.p.x) < 5.6 && Math.abs(i.p.x) > 0.4)).toBe(true);
  });

  it('applies parent transforms and merged batch material names', () => {
    const t = setup();
    const mesh = surface(t.scene, 'outdoor-batch/[ground:zone]/green_park/k', [[-10, -10, 10, 10]]);
    const root = new TransformNode('__root__', t.scene);
    root.position.set(500, 0, 200);
    root.scaling.x = -1;
    mesh.parent = root;
    t.camera.position.set(500, 2, 200);
    t.load('a', [mesh]);
    t.frame();
    const all = t.instances();
    expect(all.length).toBeGreaterThan(5);
    expect(all.every(i => Math.abs(i.p.x - 500) <= 10 && Math.abs(i.p.z - 200) <= 10)).toBe(true);
  });

  it('uses bounded draw calls with stable subsets on lower qualities', () => {
    const t = setup('film');
    const at = (q: Quality) => {
      t.art.quality = q;
      t.frame();
      return sorted(t.instances());
    };
    t.load('a', [surface(t.scene, 'green_meadow_a', [[-200, -200, 200, 200]])]);
    const film = at('film');
    let previous = film;
    for (const q of ['high', 'medium', 'low'] as const) {
      const next = at(q);
      expect(next.length).toBeGreaterThan(0);
      expect(next.length).toBeLessThan(previous.length);
      const set = new Set(previous);
      expect(next.every(i => set.has(i))).toBe(true);
      previous = next;
    }
    // 8 types, 4 approved cells each.
    expect(t.detailMeshes().length).toBeLessThanOrEqual(32);
  });

  it('mixes all four cells of a type, fixed to the ground position', () => {
    const t = setup();
    t.load('a', [surface(t.scene, 'green_meadow_a', [[-200, -200, 200, 200]])]);
    t.frame();
    const near = (list: { key: string; p: Vector3 }[]) =>
      sorted(list.filter(i => Math.hypot(i.p.x - 10, i.p.z) < 40));
    const before = t.instances();
    const cells = new Set(before.map(i => i.key).filter(k => k.startsWith('atlas-grass')));
    expect([...cells].sort()).toEqual([0, 1, 2, 3].map(v => `atlas-grass-clumps/${v}`));
    const loads = t.fetched.length;
    t.camera.position.x = 20;
    t.frame();
    expect(near(t.instances())).toEqual(near(before));
    expect(t.fetched.length).toBe(loads);
  });

  it('fetches only what is in view and releases it after travelling away', () => {
    const t = setup();
    t.load('a', [surface(t.scene, 'ground_wet_bank', [[-20, -20, 20, 20]])]);
    t.load('b', [surface(t.scene, 'road_minor', [[980, -40, 1020, 40]])]);
    t.frame();
    expect(t.fetched.length).toBeGreaterThan(0);
    expect(t.fetched.every(k => k.startsWith('atlas-reed-fans/'))).toBe(true);
    t.camera.position.x = 1000;
    t.frame();
    expect(t.instances().length).toBeGreaterThan(0);
    expect(t.detailMeshes().every(m => !m.name.includes('reed'))).toBe(true);
    expect(t.watches()).toBe(t.detailMeshes().length);
  });

  it('drops stale details on edit, unload, world loss and dispose', () => {
    const t = setup();
    t.load('a', [surface(t.scene, 'green_grass', [[-30, -30, 30, 30]])]);
    t.frame();
    expect(t.instances().length).toBeGreaterThan(0);
    // A builder edit replaces the tile's meshes.
    t.load('a', [
      surface(t.scene, 'green_grass', [[-30, -30, 30, 30]]),
      surface(t.scene, 'sidewalk', [[-30, -30, 0, 30, 0.1]]),
    ]);
    t.frame();
    expect(t.instances().filter(i => i.p.x <= 0)).toEqual([]);
    // A road from a neighbouring far tile also excludes.
    t.load('b', [surface(t.scene, 'road_major', [[0, -30, 30, 30, 0.1]])], 'far');
    t.frame();
    expect(t.instances().filter(i => plants.test(i.key))).toEqual([]);
    t.unload('b');
    t.frame();
    expect(t.instances().length).toBeGreaterThan(0);
    t.unload('a');
    t.frame();
    expect(t.instances()).toEqual([]);
    t.drop();
    t.frame();
    t.details.dispose();
    expect(t.detailMeshes()).toEqual([]);
    expect(t.watches()).toBe(0);
  });

  it('registers meshes on toggleable city layers', () => {
    const t = setup();
    t.load('a', [surface(t.scene, 'green_grass', [[-30, -30, 30, 30]])]);
    t.frame();
    const mesh = t.detailMeshes()[0]!;
    expect(
      classifyMesh({
        name: mesh.name,
        materials: [mesh.material!.name],
        ancestors: [],
        stampedLayer: (mesh.metadata as { cityLayer: string }).cityLayer,
      })?.layer,
    ).toBe('ground');
    // Already masked on the frame it is created, before the layer system classifies it.
    expect(mesh.layerMask).toBe(layerBit('ground'));
  });
});
