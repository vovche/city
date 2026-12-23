import { describe, expect, test } from 'bun:test';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { extractLegacyTrees, isLegacyTreeMesh } from '../../src/render/legacy-trees';
import { createCityTreeSystem, TREE_SPECIES } from '../../src/render/volumetric-trees';

interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}

/** One mesh with a separate welded box per box entry (one connected component each). */
function boxMesh(
  scene: Scene,
  name: string,
  materialName: string,
  boxes: Box[],
  options: { textured?: boolean; alphaTest?: boolean; vertexColors?: boolean } = {},
): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const normals: number[] = [];
  for (const b of boxes) {
    const base = positions.length / 3;
    const xs = [b.x - b.w / 2, b.x + b.w / 2];
    const ys = [b.y - b.h / 2, b.y + b.h / 2];
    const zs = [b.z - b.d / 2, b.z + b.d / 2];
    for (let ix = 0; ix < 2; ix++)
      for (let iy = 0; iy < 2; iy++)
        for (let iz = 0; iz < 2; iz++) {
          positions.push(xs[ix]!, ys[iy]!, zs[iz]!);
          normals.push(0, 1, 0);
        }
    const face = [
      [0, 1, 3, 2],
      [4, 5, 7, 6],
      [0, 1, 5, 4],
      [2, 3, 7, 6],
      [0, 2, 6, 4],
      [1, 3, 7, 5],
    ];
    for (const f of face) {
      indices.push(
        base + f[0]!,
        base + f[1]!,
        base + f[2]!,
        base + f[0]!,
        base + f[2]!,
        base + f[3]!,
      );
    }
  }
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.indices = indices;
  data.applyToMesh(mesh);
  const material = new StandardMaterial(materialName, scene);
  if (options.textured) {
    material.diffuseTexture = RawTexture.CreateRGBATexture(
      new Uint8Array([255, 255, 255, 255]),
      1,
      1,
      scene,
      false,
      false,
    );
  }
  if (options.alphaTest) material.transparencyMode = Material.MATERIAL_ALPHATEST;
  mesh.material = material;
  if (options.vertexColors) {
    const colors = new Float32Array((positions.length / 3) * 4).fill(1);
    mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  }
  return mesh;
}

function scene(): { scene: Scene; dispose: () => void } {
  const engine = new NullEngine();
  const s = new Scene(engine);
  return {
    scene: s,
    dispose: () => {
      s.dispose();
      engine.dispose();
    },
  };
}

describe('legacy tree recognition', () => {
  test('city and region legacy tree meshes are recognised; volumetric ones are not', () => {
    const { scene: s, dispose } = scene();
    try {
      const canopy = boxMesh(s, 'static/okhtyrka/tree_canopy_a', 'tree_canopy_a', []);
      const region = boxMesh(s, 'static/okhtyrka/region_tree_b', 'region_tree_b', []);
      const volumetric = boxMesh(s, 'volumetric-trees/crown/oak/0_0', 'tree_foliage_oak', []);
      expect(isLegacyTreeMesh(canopy)).toBe(true);
      expect(isLegacyTreeMesh(region)).toBe(true);
      expect(isLegacyTreeMesh(volumetric)).toBe(false);
    } finally {
      dispose();
    }
  });
});

describe('runtime legacy tree extraction', () => {
  test('merged city crowns cluster per trunk and produce manifest rows', () => {
    const { scene: s, dispose } = scene();
    try {
      const canopy = boxMesh(s, 'static/okhtyrka/tree_canopy_a', 'tree_canopy_a', [
        { x: 2, y: 5, z: 3, w: 2, h: 3, d: 2 },
        { x: 2, y: 4.2, z: 3, w: 2.6, h: 2, d: 2.4 },
        { x: 30, y: 5, z: -10, w: 2.4, h: 2.2, d: 2.4 },
      ]);
      const trunk = boxMesh(s, 'static/okhtyrka/tree_trunk', 'tree_trunk', [
        { x: 2, y: 1.5, z: 3, w: 0.4, h: 3, d: 0.4 },
        { x: 30, y: 1.5, z: -10, w: 0.4, h: 3, d: 0.4 },
      ]);
      const result = extractLegacyTrees([canopy, trunk]);
      expect(result.trees.length).toBe(2);
      expect(result.legacy).toEqual([canopy, trunk]);
      const near = result.trees.find(r => Math.hypot(r[0] - 2, r[2] - 3) < 1)!;
      expect(near).toBeDefined();
      expect(near[1]).toBeCloseTo(0, 3); // trunk base is the ground
      expect(near[3]).toBeGreaterThan(0.2);
      expect(near[4]).toBeGreaterThanOrEqual(0);
      expect(near[4]).toBeLessThan(TREE_SPECIES.length);
      expect(near[5]).toBeGreaterThanOrEqual(0);
      expect(near[5]).toBeLessThan(Math.PI * 2);
    } finally {
      dispose();
    }
  });

  test('outer-region tree cones each become one volumetric tree', () => {
    const { scene: s, dispose } = scene();
    try {
      const a = boxMesh(s, 'static/okhtyrka/region_tree_a', 'region_tree_a', [
        { x: -5000, y: 10, z: 20, w: 6, h: 12, d: 6 },
        { x: -4920, y: 8, z: 40, w: 4, h: 10, d: 4 },
      ]);
      const b = boxMesh(s, 'static/okhtyrka/region_tree_b', 'region_tree_b', [
        { x: 6000, y: 9, z: -30, w: 5, h: 11, d: 5 },
      ]);
      const result = extractLegacyTrees([a, b]);
      expect(result.trees.length).toBe(3);
      expect(result.trees.filter(t => t[4] === 0).length).toBe(2);
      expect(result.trees.filter(t => t[4] === 1).length).toBe(1);
      expect(result.legacy).toEqual([a, b]);
    } finally {
      dispose();
    }
  });

  test('CityTreeSystem.addTrees appends sectors to an existing system', () => {
    const { scene: s, dispose } = scene();
    try {
      const system = createCityTreeSystem(s, {
        format: 'bell-trees',
        version: 1,
        species: [...TREE_SPECIES],
        trees: [],
      });
      expect(system.shadowCasters().length).toBe(0);
      system.addTrees([
        [0, 0, 0, 1, 1, 0],
        [0.5, 0, 0.5, 1.1, 1, 0.2],
        [600, 0, 0, 1, 0, 0],
      ]);
      // Two oaks in one sector + one spruce in another sector -> 4 thin-instance meshes.
      expect(system.shadowCasters().length).toBe(4);
      const oaks = s.getMeshByName('volumetric-trees/crown/oak/0_0') as Mesh;
      expect(oaks.thinInstanceCount).toBe(2);
      expect(s.getMeshByName('volumetric-trees/crown/spruce/1_0')).not.toBeNull();
      system.dispose();
      expect(s.meshes.some(m => (m.metadata as { volumetricTree?: boolean })?.volumetricTree)).toBe(
        false,
      );
    } finally {
      dispose();
    }
  });
});
