// The schoolyard's spruces and small trees, planted where bell has them and drawn with the city's
// own tree models, so they match the town around and cost a few instanced draws. Their trunks are
// painted white at the foot, as schoolyard trunks are.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Scene } from '@babylonjs/core/scene';
import type { Quality } from '../render/quality-levels';
import { createCityTreeSystem, TREE_SPECIES_HEIGHT_M } from '../render/volumetric-trees';
import { schoolGroundY, schoolTreePlaces } from './school-layout';
import { SCHOOL_SITE, schoolToWorld, schoolYToWorld } from './school-world';

/** Heights in bell's yard, school metres. */
const TALL_M = 10;
const SMALL_M = 4.6;
const WHITE_M = 1;

export interface SchoolTrees {
  setCamera(x: number, z: number): void;
  dispose(): void;
}

export function createSchoolTrees(scene: Scene, quality: Quality, white: Material): SchoolTrees {
  const places = schoolTreePlaces();
  const system = createCityTreeSystem(scene, {
    format: 'bell-trees',
    version: 1,
    species: ['spruce'],
    trees: places.map((place, i) => {
      const world = schoolToWorld(place.x, place.z);
      const height = (place.spruce ? TALL_M * place.spruce : SMALL_M) * SCHOOL_SITE.scale;
      return [
        world.x,
        schoolYToWorld(schoolGroundY(place.x, place.z)),
        world.z,
        height / TREE_SPECIES_HEIGHT_M.spruce,
        0,
        i * 2.4,
      ] as const;
    }),
  });
  system.setQuality(quality);

  const feet = places.map(place => {
    const radius = (place.spruce ? 0.24 : 0.16) * SCHOOL_SITE.scale;
    const height = WHITE_M * SCHOOL_SITE.scale;
    const foot = MeshBuilder.CreateCylinder(
      'school-site/foot',
      { height, diameter: radius * 2, tessellation: 8, cap: Mesh.NO_CAP },
      scene,
    );
    const world = schoolToWorld(place.x, place.z);
    foot.position.set(
      world.x,
      schoolYToWorld(schoolGroundY(place.x, place.z)) + height / 2,
      world.z,
    );
    return foot;
  });
  const painted = Mesh.MergeMeshes(feet, true, true);
  if (painted) {
    painted.name = 'school-site/feet';
    painted.material = white;
    painted.isPickable = false;
  }

  return {
    setCamera(x, z) {
      system.setCameraPos(x, z);
      system.update();
    },
    dispose() {
      system.dispose();
      painted?.dispose(false, false);
    },
  };
}
