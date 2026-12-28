import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { createSchoolMaterials } from '../../src/site/school-materials';

function wall(scene: Scene, last: number) {
  const mesh = new Mesh('building', scene);
  const positions = new Float32Array((last + 1) * 3);
  positions.set([1, 0, 0, 0, 1, 0], (last - 1) * 3);
  const colours = new Float32Array((last + 1) * 4);
  colours.set([0, 0, 1, 1], last * 4);
  mesh.setVerticesData('position', positions);
  mesh.setVerticesData('color', colours);
  mesh.setIndices(Uint32Array.of(0, last - 1, last));
  mesh.material = new PBRMaterial('flat', scene);
  return mesh;
}

for (const uintIndices of [false, true]) {
  test(`school walls preserve high corners with ${uintIndices ? '32-bit' : 'only 16-bit'} indices`, () => {
    const engine = new NullEngine();
    engine.getCaps().uintIndices = uintIndices;
    const scene = new Scene(engine);
    const shadow = { bind() {}, draw() {}, dispose() {} };
    const materials = createSchoolMaterials(scene, shadow, 'day');
    try {
      const small = wall(scene, 65_535);
      const large = wall(scene, 65_536);
      const original = large.getIndices();
      materials.apply([small, large]);
      expect(small.isUnIndexed).toBe(false);
      expect(large.isUnIndexed).toBe(!uintIndices);
      if (uintIndices) {
        expect(large.getIndices()).toBe(original);
      } else {
        expect(large.subMeshes[0]!.verticesCount).toBe(3);
        expect(large.getVerticesData('position')).toEqual(
          Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0),
        );
        expect(large.getVerticesData('color')!.slice(-4)).toEqual(Float32Array.of(0, 0, 1, 1));
      }
    } finally {
      materials.dispose();
      scene.dispose();
      engine.dispose();
    }
  });
}
